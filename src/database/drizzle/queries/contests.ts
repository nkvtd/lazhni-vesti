import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
    calculateSessionScoreV2,
    evaluateLetterFeedback,
    LETTER_PENALTY,
    type LetterFeedback,
    normalizeSingleWord,
    OPTIONS_PENALTY,
    PHASE1_MAX_SCORE,
} from "../../../utils/score";
import type { Db, DbOrTx } from "../db";
import {
    type BlankProgressState,
    type ContestEntryItem,
    type ContestRoundItem,
    type ContestRoundProgress,
    contestEntries,
    stagedArticles,
    user,
    type WeeklyContestItem,
    weeklyContests,
} from "../schema";
import { buildOptions, countLifelines } from "./gameplay";
import { awardBadgeByName } from "./gamification";
import { validateSingleWordBlanks } from "./staging";

export type ContestBlank = {
    index: number;
    solved: boolean;
    hintUsed: boolean;
    wrongAttempts: number;
    revealedAnswer?: string;
    revealedHint?: string;
    answerLength: number;
    hint: string;
    hasDecoys: boolean;
    revealedLetters: Array<{ position: number; char: string }>;
    eliminatedOptions: string[];
    options?: string[];
    letterFeedback?: LetterFeedback[];
};

export type ContestRunState = {
    contestId: number;
    roundIndex: number;
    totalRounds: number;
    roundScore: number;
    totalScore: number;
    wrongGuessesCount: number;
    deadlineIso: string;
    finished: boolean;
    round: {
        templateTitle: string;
        sourceName: string;
        eventContext: string | null;
        blanks: ContestBlank[];
    } | null;
};

export type ContestMoveResult = {
    run: ContestRunState;
    correct?: boolean;
    letterFeedback?: LetterFeedback[];
    revealedAnswer?: string;
    revealedHint?: string;
    position?: number;
    char?: string;
};

export type ContestStanding = {
    userId: string;
    username: string;
    score: number;
    penaltySeconds: number;
    finishedAt: string | null;
    isFinished: boolean;
    elapsedSeconds: number | null;
    isExpired: boolean;
};

const CONTEST_ERROR = "Натпреварот не постои.";
const INACTIVE_ERROR = "Натпреварот не е активен.";
const NO_ACTIVE_ROUND_ERROR = "Натпреварот е завршен.";
const ONE_WORD_ERROR = "Внесете точно еден збор (без празни места).";
const INVALID_BLANK_ERROR = "Невалиден збор.";

function roundIsLocked(rp: ContestRoundProgress | undefined): boolean {
    return rp !== undefined && (rp.solved || rp.score === 0);
}

function entryDeadline(
    contest: WeeklyContestItem,
    entry: Pick<ContestEntryItem, "startedAt">,
): Date {
    return new Date(
        Math.min(
            entry.startedAt.getTime() + contest.durationSeconds * 1000,
            contest.endsAt.getTime(),
        ),
    );
}

function activeRoundIndex(
    roundsProgress: ContestRoundProgress[],
    totalRounds: number,
): number {
    for (let i = 0; i < totalRounds; i += 1) {
        if (!roundIsLocked(roundsProgress[i])) return i;
    }
    return totalRounds;
}

function freshRoundProgress(): ContestRoundProgress {
    return {
        progress: {},
        usedLifelines: {
            revealedLetters: {},
            optionsUnlocked: [],
            freeAssists: [],
        },
        solved: false,
        score: PHASE1_MAX_SCORE,
    };
}

function roundWrongCount(rp: ContestRoundProgress): number {
    return Object.values(rp.progress).reduce(
        (sum, state) => sum + (state?.wrongAttempts ?? 0),
        0,
    );
}

function rescoreRound(rp: ContestRoundProgress): number {
    const counts = countLifelines(rp.usedLifelines);
    return calculateSessionScoreV2(
        roundWrongCount(rp),
        counts.letters,
        counts.options,
    );
}

function firstUnrevealedPosition(answer: string, revealed: number[]): number {
    const revealedSet = new Set(revealed);
    for (let i = 0; i < answer.length; i += 1) {
        if (/\s/.test(answer[i])) continue;
        if (!revealedSet.has(i)) return i;
    }
    return -1;
}

function sanitizeRound(
    contestId: number,
    roundIndex: number,
    item: ContestRoundItem,
    rp: ContestRoundProgress,
): NonNullable<ContestRunState["round"]> {
    const locked = rp.solved || rp.score === 0;

    return {
        templateTitle: item.templateTitle,
        sourceName: item.sourceName,
        eventContext: item.eventContext ?? null,
        blanks: item.blanks.map((b) => {
            const state = rp.progress[String(b.index)];
            const solved = state?.solved ?? false;
            const hintUsed = state?.hintUsed ?? false;
            const revealed =
                rp.usedLifelines.revealedLetters[String(b.index)] ?? [];
            const optionsActive =
                rp.usedLifelines.optionsUnlocked.includes(b.index) ||
                rp.usedLifelines.freeAssists.includes(b.index);
            const options = optionsActive
                ? buildOptions(contestId * 1000 + roundIndex * 100 + b.index, b)
                : null;

            return {
                index: b.index,
                solved,
                hintUsed,
                wrongAttempts: state?.wrongAttempts ?? 0,
                revealedAnswer: solved || locked ? b.answer : undefined,
                revealedHint: hintUsed || locked ? b.hint : undefined,
                answerLength: b.answer.trim().length,
                hint: b.hint,
                hasDecoys: buildOptions(0, b) !== null,
                eliminatedOptions: [],
                revealedLetters: revealed
                    .filter(
                        (position) =>
                            Number.isInteger(position) &&
                            position >= 0 &&
                            position < b.answer.length,
                    )
                    .map((position) => ({
                        position,
                        char: b.answer[position],
                    })),
                ...(options ? { options } : {}),
            };
        }),
    };
}

function buildRunState(
    contest: WeeklyContestItem,
    entry: ContestEntryItem,
    roundsProgress: ContestRoundProgress[],
): ContestRunState {
    const totalRounds = contest.rounds.length;
    const roundIndex = activeRoundIndex(roundsProgress, totalRounds);
    const finished = entry.finishedAt != null;
    const item = contest.rounds[roundIndex];
    const rp = roundsProgress[roundIndex];
    const deadline = entryDeadline(contest, entry);

    return {
        contestId: contest.id,
        roundIndex,
        totalRounds,
        roundScore: rp?.score ?? PHASE1_MAX_SCORE,
        totalScore: sumScores(roundsProgress),
        wrongGuessesCount: entry.wrongGuessesCount,
        deadlineIso: deadline.toISOString(),
        finished,
        round:
            !finished && item
                ? sanitizeRound(
                      contest.id,
                      roundIndex,
                      item,
                      rp ?? freshRoundProgress(),
                  )
                : null,
    };
}

function sumScores(roundsProgress: ContestRoundProgress[]): number {
    return roundsProgress.reduce(
        (sum, r) => sum + (r?.solved ? r.score : 0),
        0,
    );
}

async function persistProgress(
    tx: DbOrTx,
    entry: ContestEntryItem,
    roundsProgress: ContestRoundProgress[],
) {
    await tx
        .update(contestEntries)
        .set({
            roundsProgress,
            score: sumScores(roundsProgress),
            penaltySeconds: entry.wrongGuessesCount * 15,
            wrongGuessesCount: entry.wrongGuessesCount,
        })
        .where(eq(contestEntries.id, entry.id));
}

async function finalizeEntry(
    tx: DbOrTx,
    entry: ContestEntryItem,
    roundsProgress: ContestRoundProgress[],
    finishedAt: Date,
): Promise<ContestEntryItem> {
    const score = sumScores(roundsProgress);
    const penaltySeconds = entry.wrongGuessesCount * 15;
    await tx
        .update(contestEntries)
        .set({
            finishedAt,
            score,
            penaltySeconds,
            roundsProgress,
            wrongGuessesCount: entry.wrongGuessesCount,
        })
        .where(eq(contestEntries.id, entry.id));
    return { ...entry, finishedAt, score, penaltySeconds, roundsProgress };
}

async function afterRoundChange(
    tx: DbOrTx,
    contest: WeeklyContestItem,
    entry: ContestEntryItem,
    roundsProgress: ContestRoundProgress[],
    roundIndex: number,
): Promise<ContestEntryItem> {
    if (roundIsLocked(roundsProgress[roundIndex])) {
        if (roundIndex >= contest.rounds.length - 1) {
            return finalizeEntry(tx, entry, roundsProgress, new Date());
        }
        if (!roundsProgress[roundIndex + 1]) {
            roundsProgress[roundIndex + 1] = freshRoundProgress();
        }
    }
    await persistProgress(tx, entry, roundsProgress);
    return entry;
}

async function loadLockedEntry(
    tx: DbOrTx,
    userId: string,
    contestId: number,
): Promise<
    | { error: string }
    | {
          contest: WeeklyContestItem;
          entry: ContestEntryItem;
          roundsProgress: ContestRoundProgress[];
          deadline: Date;
      }
> {
    const [contest] = await tx
        .select()
        .from(weeklyContests)
        .where(eq(weeklyContests.id, contestId));
    if (!contest) return { error: CONTEST_ERROR };

    const [entry] = await tx
        .select()
        .from(contestEntries)
        .where(
            and(
                eq(contestEntries.contestId, contestId),
                eq(contestEntries.userId, userId),
            ),
        )
        .for("update");
    if (!entry) return { error: "Не сте го започнале натпреварот." };

    return {
        contest,
        entry,
        roundsProgress: entry.roundsProgress ?? [],
        deadline: entryDeadline(contest, entry),
    };
}

async function expireIfNeeded(
    tx: DbOrTx,
    contest: WeeklyContestItem,
    entry: ContestEntryItem,
    roundsProgress: ContestRoundProgress[],
    deadline: Date,
): Promise<{ expired: true; run: ContestRunState } | null> {
    if (entry.finishedAt || Date.now() <= deadline.getTime()) return null;
    const finalized = await finalizeEntry(tx, entry, roundsProgress, deadline);
    return {
        expired: true,
        run: buildRunState(contest, finalized, roundsProgress),
    };
}

type RoundContext = {
    contest: WeeklyContestItem;
    entry: ContestEntryItem;
    roundsProgress: ContestRoundProgress[];
    roundIndex: number;
    item: ContestRoundItem;
    rp: ContestRoundProgress;
};

async function runOnActiveRound(
    db: Db,
    params: { userId: string; contestId: number },
    handler: (
        ctx: RoundContext,
    ) => Promise<
        | { changed: boolean; result: Omit<ContestMoveResult, "run"> }
        | { error: string }
    >,
): Promise<
    | ContestMoveResult
    | { error: string }
    | { expired: true; run: ContestRunState }
> {
    return db.transaction(async (tx) => {
        const loaded = await loadLockedEntry(
            tx,
            params.userId,
            params.contestId,
        );
        if ("error" in loaded) return loaded;

        const { contest, entry, roundsProgress } = loaded;
        const expired = await expireIfNeeded(
            tx,
            contest,
            entry,
            roundsProgress,
            loaded.deadline,
        );
        if (expired) return expired;

        if (entry.finishedAt) {
            return { run: buildRunState(contest, entry, roundsProgress) };
        }

        const roundIndex = activeRoundIndex(
            roundsProgress,
            contest.rounds.length,
        );
        const item = contest.rounds[roundIndex];
        if (!item) return { error: NO_ACTIVE_ROUND_ERROR };
        roundsProgress[roundIndex] ??= freshRoundProgress();

        const out = await handler({
            contest,
            entry,
            roundsProgress,
            roundIndex,
            item,
            rp: roundsProgress[roundIndex],
        });
        if ("error" in out) return out;

        const finalEntry = out.changed
            ? await afterRoundChange(
                  tx,
                  contest,
                  entry,
                  roundsProgress,
                  roundIndex,
              )
            : entry;

        return {
            run: buildRunState(contest, finalEntry, roundsProgress),
            ...out.result,
        };
    });
}

export async function startContestEntry(
    db: Db,
    userId: string,
    contestId: number,
): Promise<{ run: ContestRunState } | { error: string }> {
    return db.transaction(async (tx) => {
        const [contest] = await tx
            .select()
            .from(weeklyContests)
            .where(eq(weeklyContests.id, contestId));
        if (!contest) return { error: CONTEST_ERROR };

        const now = Date.now();
        if (
            !(
                contest.startsAt.getTime() <= now &&
                now < contest.endsAt.getTime()
            )
        ) {
            return { error: INACTIVE_ERROR };
        }

        await tx
            .select({ id: user.id })
            .from(user)
            .where(eq(user.id, userId))
            .for("update");

        const [existing] = await tx
            .select()
            .from(contestEntries)
            .where(
                and(
                    eq(contestEntries.contestId, contestId),
                    eq(contestEntries.userId, userId),
                ),
            )
            .for("update");

        if (existing) {
            const roundsProgress = existing.roundsProgress ?? [];
            const expired = await expireIfNeeded(
                tx,
                contest,
                existing,
                roundsProgress,
                entryDeadline(contest, existing),
            );
            if (expired) return { run: expired.run };
            return { run: buildRunState(contest, existing, roundsProgress) };
        }

        const [inserted] = await tx
            .insert(contestEntries)
            .values({
                contestId,
                userId,
                roundsProgress: [freshRoundProgress()],
            })
            .returning();

        return {
            run: buildRunState(contest, inserted, inserted.roundsProgress),
        };
    });
}

export async function submitContestGuess(
    db: Db,
    params: {
        userId: string;
        contestId: number;
        blankIndex: number;
        guess: string;
    },
) {
    return runOnActiveRound(db, params, async ({ entry, item, rp }) => {
        const blank = item.blanks.find((b) => b.index === params.blankIndex);
        if (!blank) return { error: INVALID_BLANK_ERROR };

        const guess = normalizeSingleWord(params.guess);
        if (!guess) return { error: ONE_WORD_ERROR };

        const key = String(blank.index);
        const slot: BlankProgressState = rp.progress[key] ?? {
            solved: false,
            hintUsed: false,
            wrongAttempts: 0,
        };
        rp.progress[key] = slot;

        if (slot.solved) return { changed: false, result: { correct: true } };

        const answer = normalizeSingleWord(blank.answer);
        const correct = guess === answer;
        let letterFeedback: LetterFeedback[] | undefined;

        if (correct) {
            slot.solved = true;
            slot.revealedAnswer = blank.answer;
        } else {
            slot.wrongAttempts += 1;
            entry.wrongGuessesCount += 1;
            letterFeedback = evaluateLetterFeedback(guess, answer);
        }

        rp.score = rescoreRound(rp);
        if (
            item.blanks.every(
                (b) => rp.progress[String(b.index)]?.solved === true,
            )
        ) {
            rp.solved = true;
        }

        return {
            changed: true,
            result: {
                correct,
                ...(letterFeedback ? { letterFeedback } : {}),
                ...(correct ? { revealedAnswer: blank.answer } : {}),
            },
        };
    });
}

export async function revealContestLetter(
    db: Db,
    params: { userId: string; contestId: number; blankIndex: number },
) {
    return runOnActiveRound(db, params, async ({ item, rp }) => {
        const blank = item.blanks.find((b) => b.index === params.blankIndex);
        if (!blank) return { error: INVALID_BLANK_ERROR };

        const key = String(blank.index);
        const revealed = rp.usedLifelines.revealedLetters[key] ?? [];
        const position = rp.progress[key]?.solved
            ? -1
            : firstUnrevealedPosition(blank.answer, revealed);
        if (position < 0) {
            return { error: "Сите букви од овој збор се откриени." };
        }
        if (rescoreRound(rp) <= LETTER_PENALTY) {
            return {
                error: `Немате доволно поени за откривање буква (потребни се над ${LETTER_PENALTY} поени).`,
            };
        }

        rp.usedLifelines.revealedLetters[key] = [
            ...new Set([...revealed, position]),
        ].sort((a, b) => a - b);
        rp.score = rescoreRound(rp);

        return {
            changed: true,
            result: { position, char: blank.answer[position] },
        };
    });
}

export async function unlockContestOptions(
    db: Db,
    params: {
        userId: string;
        contestId: number;
        blankIndex: number;
        autoAssist?: boolean;
    },
) {
    return runOnActiveRound(
        db,
        params,
        async ({ contest, roundIndex, item, rp }) => {
            const blank = item.blanks.find(
                (b) => b.index === params.blankIndex,
            );
            if (!blank) return { error: INVALID_BLANK_ERROR };

            const options = buildOptions(
                contest.id * 1000 + roundIndex * 100 + blank.index,
                blank,
            );
            if (!options) {
                return { error: "Нема доволно валидни опции за овој збор." };
            }

            if (
                rp.usedLifelines.optionsUnlocked.includes(blank.index) ||
                rp.usedLifelines.freeAssists.includes(blank.index)
            ) {
                return { changed: false, result: {} };
            }

            const key = String(blank.index);
            if (rp.progress[key]?.solved) {
                return { error: "Овој збор е веќе решен." };
            }

            const freeAssist =
                params.autoAssist === true &&
                (rp.progress[key]?.wrongAttempts ?? 0) >= 3;
            if (!freeAssist && rescoreRound(rp) <= OPTIONS_PENALTY) {
                return {
                    error: `Немате доволно поени за опции (потребни се над ${OPTIONS_PENALTY} поени).`,
                };
            }

            if (freeAssist) {
                rp.usedLifelines.freeAssists = [
                    ...rp.usedLifelines.freeAssists,
                    blank.index,
                ];
            } else {
                rp.usedLifelines.optionsUnlocked = [
                    ...rp.usedLifelines.optionsUnlocked,
                    blank.index,
                ];
            }
            rp.score = rescoreRound(rp);

            return { changed: true, result: {} };
        },
    );
}

export async function getContestStandings(
    db: Db,
    contestId: number,
): Promise<ContestStanding[]> {
    const [contest] = await db
        .select()
        .from(weeklyContests)
        .where(eq(weeklyContests.id, contestId));
    if (!contest) return [];

    const timeRank = sql`COALESCE(EXTRACT(EPOCH FROM (${contestEntries.finishedAt} - ${contestEntries.startedAt})), ${contest.durationSeconds + 1}) + ${contestEntries.penaltySeconds}`;

    const rows = await db
        .select({
            userId: contestEntries.userId,
            username: user.name,
            score: contestEntries.score,
            penaltySeconds: contestEntries.penaltySeconds,
            finishedAt: contestEntries.finishedAt,
            startedAt: contestEntries.startedAt,
        })
        .from(contestEntries)
        .innerJoin(user, eq(contestEntries.userId, user.id))
        .where(eq(contestEntries.contestId, contestId))
        .orderBy(desc(contestEntries.score), asc(timeRank))
        .limit(50);

    const standings: ContestStanding[] = rows.map((row) => ({
        userId: row.userId,
        username: row.username,
        score: row.score,
        penaltySeconds: row.penaltySeconds,
        finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
        isFinished: row.finishedAt != null,
        elapsedSeconds: row.finishedAt
            ? Math.max(
                  0,
                  Math.round(
                      (row.finishedAt.getTime() - row.startedAt.getTime()) /
                          1000,
                  ),
              )
            : null,
        isExpired:
            row.finishedAt == null &&
            Date.now() >
                Math.min(
                    row.startedAt.getTime() + contest.durationSeconds * 1000,
                    contest.endsAt.getTime(),
                ),
    }));

    if (
        Date.now() > contest.endsAt.getTime() &&
        standings.length > 0 &&
        standings[0].score > 0
    ) {
        await awardBadgeByName(db, standings[0].userId, "Шампион на неделата");
    }

    return standings;
}

export async function getContestPageData(db: Db, userId?: string) {
    const now = Date.now();
    const contests = await db
        .select()
        .from(weeklyContests)
        .orderBy(desc(weeklyContests.startsAt));

    const summarize = (contest: WeeklyContestItem) => ({
        id: contest.id,
        title: contest.title,
        startsAtIso: contest.startsAt.toISOString(),
        endsAtIso: contest.endsAt.toISOString(),
        durationSeconds: contest.durationSeconds,
        roundsCount: contest.rounds.length,
    });

    const active = contests.find(
        (contest) =>
            contest.startsAt.getTime() <= now && now < contest.endsAt.getTime(),
    );
    const upcoming = [...contests]
        .reverse()
        .find((contest) => contest.startsAt.getTime() > now);
    const pastContests = contests.filter(
        (contest) => contest.endsAt.getTime() <= now,
    );
    const selected = active ?? upcoming ?? pastContests[0] ?? null;

    const status: "active" | "upcoming" | "finished" = !selected
        ? "upcoming"
        : active
          ? "active"
          : selected.startsAt.getTime() > now
            ? "upcoming"
            : "finished";

    let entry: ContestRunState | null = null;
    if (userId && selected) {
        const [row] = await db
            .select()
            .from(contestEntries)
            .where(
                and(
                    eq(contestEntries.contestId, selected.id),
                    eq(contestEntries.userId, userId),
                ),
            );
        if (row) {
            const roundsProgress = row.roundsProgress ?? [];
            const deadline = entryDeadline(selected, row);
            const current =
                row.finishedAt == null && Date.now() > deadline.getTime()
                    ? await finalizeEntry(db, row, roundsProgress, deadline)
                    : row;
            entry = buildRunState(selected, current, roundsProgress);
        }
    }

    return {
        serverNowIso: new Date().toISOString(),
        contest: selected ? summarize(selected) : null,
        status,
        entry,
        pastContests: pastContests.map(summarize),
        standings: selected ? await getContestStandings(db, selected.id) : [],
    };
}

export async function createWeeklyContest(
    db: Db,
    input: {
        title: string;
        startsAt: string;
        endsAt: string;
        durationSeconds?: number;
        articleIds: number[];
    },
): Promise<{ contest: WeeklyContestItem } | { error: string }> {
    const title = input.title.trim();
    if (!title) return { error: "Насловот е задолжителен." };

    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (
        !Number.isFinite(startsAt.getTime()) ||
        !Number.isFinite(endsAt.getTime()) ||
        startsAt >= endsAt
    ) {
        return { error: "Невалиден период на натпреварот." };
    }

    const articleIds = Array.from(new Set(input.articleIds)).filter(
        (id) => Number.isInteger(id) && id > 0,
    );
    if (articleIds.length < 2 || articleIds.length > 5) {
        return { error: "Изберете 2–5 наслови." };
    }

    const articles = await db
        .select()
        .from(stagedArticles)
        .where(inArray(stagedArticles.id, articleIds));
    const byId = new Map(articles.map((article) => [article.id, article]));

    const rounds: ContestRoundItem[] = [];
    for (const [index, id] of articleIds.entries()) {
        const article = byId.get(id);
        if (!article) return { error: "Избраната вест не постои." };

        const suggestion = article.aiSuggestion;
        if (!suggestion?.templateTitle || !suggestion.blanks?.length) {
            return {
                error: `Веста „${article.originalTitle}“ нема валиден AI предлог.`,
            };
        }
        const validationError = validateSingleWordBlanks(
            suggestion.templateTitle,
            suggestion.blanks,
        );
        if (validationError) return { error: validationError };

        rounds.push({
            index,
            originalTitle: article.originalTitle,
            templateTitle: suggestion.templateTitle,
            sourceName: article.sourceName,
            sourceUrl: article.sourceUrl,
            eventContext: suggestion.eventContext ?? null,
            blanks: suggestion.blanks,
        });
    }

    const durationSeconds =
        input.durationSeconds &&
        Number.isInteger(input.durationSeconds) &&
        input.durationSeconds > 0
            ? input.durationSeconds
            : 600;

    const [contest] = await db
        .insert(weeklyContests)
        .values({ title, startsAt, endsAt, durationSeconds, rounds })
        .returning();
    return { contest };
}

export async function getWeeklyContests(db: Db) {
    const rows = await db
        .select()
        .from(weeklyContests)
        .orderBy(desc(weeklyContests.startsAt));
    return rows.map((contest) => ({
        id: contest.id,
        title: contest.title,
        startsAt: contest.startsAt,
        endsAt: contest.endsAt,
        durationSeconds: contest.durationSeconds,
        roundsCount: contest.rounds.length,
    }));
}
