import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, expect, it } from "vitest";
import {
    createWeeklyContest,
    getContestStandings,
    startContestEntry,
    submitContestGuess,
} from "../../src/database/drizzle/queries/contests";
import {
    badges,
    contestEntries,
    stagedArticles,
    usersToBadges,
    weeklyContests,
} from "../../src/database/drizzle/schema";
import {
    createUser,
    describeDb,
    migrateTestDb,
    testDb,
    truncateAll,
} from "./helpers/db";

type GuessResult = Awaited<ReturnType<typeof submitContestGuess>>;

function runOf(result: GuessResult) {
    if ("error" in result) throw new Error(result.error);
    return result.run;
}

async function insertArticle() {
    const [row] = await testDb()
        .insert(stagedArticles)
        .values({
            sourceName: "Тест портал",
            originalTitle: `Наслов ${crypto.randomUUID()}`,
            sourceUrl: `https://example.com/${crypto.randomUUID()}`,
            status: "approved",
            aiSuggestion: {
                templateTitle: "Владата {{0}}",
                blanks: [
                    {
                        index: 0,
                        answer: "вести",
                        hint: "множина",
                        decoys: ["лаги", "муабет", "шпекулации"],
                    },
                ],
            },
        })
        .returning();
    return row;
}

async function createContest(durationSeconds: number, endsInMs: number) {
    const a1 = await insertArticle();
    const a2 = await insertArticle();
    const created = await createWeeklyContest(testDb(), {
        title: "Неделен натпревар",
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + endsInMs).toISOString(),
        durationSeconds,
        articleIds: [a1.id, a2.id],
    });
    if ("error" in created) throw new Error(created.error);
    return created.contest;
}

describeDb("weekly contests", () => {
    beforeAll(migrateTestDb);
    beforeEach(truncateAll);

    it("runs a full entry and only counts solved rounds", async () => {
        const contest = await createContest(600, 3_600_000);
        const player = await createUser();

        const started = await startContestEntry(
            testDb(),
            player.id,
            contest.id,
        );
        if ("error" in started) throw new Error(started.error);
        expect(started.run.totalRounds).toBe(2);
        expect(started.run.roundIndex).toBe(0);

        const [entry] = await testDb()
            .select()
            .from(contestEntries)
            .where(eq(contestEntries.userId, player.id));
        expect(started.run.deadlineIso).toBe(
            new Date(entry.startedAt.getTime() + 600_000).toISOString(),
        );

        const round1 = runOf(
            await submitContestGuess(testDb(), {
                userId: player.id,
                contestId: contest.id,
                blankIndex: 0,
                guess: "вести",
            }),
        );
        expect(round1.roundIndex).toBe(1);
        expect(round1.totalScore).toBe(850);

        // Only solved rounds count; the first miss of a round is free.
        await submitContestGuess(testDb(), {
            userId: player.id,
            contestId: contest.id,
            blankIndex: 0,
            guess: "лаги",
        });
        const pending = runOf(
            await submitContestGuess(testDb(), {
                userId: player.id,
                contestId: contest.id,
                blankIndex: 0,
                guess: "муабет",
            }),
        );
        expect(pending.roundScore).toBe(820);
        expect(pending.totalScore).toBe(850);

        const standingsMid = await getContestStandings(testDb(), contest.id);
        expect(standingsMid[0].score).toBe(850);

        const finished = runOf(
            await submitContestGuess(testDb(), {
                userId: player.id,
                contestId: contest.id,
                blankIndex: 0,
                guess: "вести",
            }),
        );
        expect(finished.finished).toBe(true);

        const [row] = await testDb()
            .select()
            .from(contestEntries)
            .where(eq(contestEntries.userId, player.id));
        expect(row.finishedAt).not.toBeNull();
        expect(row.score).toBe(1670); // 850 + 820
        expect(row.wrongGuessesCount).toBe(2);
        expect(row.penaltySeconds).toBe(30);

        const standings = await getContestStandings(testDb(), contest.id);
        expect(standings).toHaveLength(1);
        expect(standings[0].score).toBe(1670);
        expect(standings[0].isFinished).toBe(true);
    });

    it("caps the entry deadline at the contest end", async () => {
        const contest = await createContest(100_000, 300_000);
        const player = await createUser();

        const started = await startContestEntry(
            testDb(),
            player.id,
            contest.id,
        );
        if ("error" in started) throw new Error(started.error);

        expect(started.run.deadlineIso).toBe(contest.endsAt.toISOString());
    });

    it("breaks score ties by elapsed time plus penalty", async () => {
        const now = Date.now();
        const [contest] = await testDb()
            .insert(weeklyContests)
            .values({
                title: "Тај-брејк",
                startsAt: new Date(now - 3_600_000),
                endsAt: new Date(now + 3_600_000),
                durationSeconds: 600,
                rounds: [],
            })
            .returning();

        const first = await createUser();
        const second = await createUser();
        const third = await createUser();

        await testDb()
            .insert(contestEntries)
            .values([
                {
                    contestId: contest.id,
                    userId: first.id,
                    startedAt: new Date(now - 200_000),
                    finishedAt: new Date(now - 100_000), // 100s
                    score: 900,
                    penaltySeconds: 0,
                },
                {
                    contestId: contest.id,
                    userId: second.id,
                    startedAt: new Date(now - 300_000),
                    finishedAt: new Date(now - 100_000), // 200s
                    score: 900,
                    penaltySeconds: 0,
                },
                {
                    contestId: contest.id,
                    userId: third.id,
                    startedAt: new Date(now - 190_000),
                    finishedAt: new Date(now - 100_000), // 90s + 20 penalty
                    score: 900,
                    penaltySeconds: 20,
                },
            ]);

        const standings = await getContestStandings(testDb(), contest.id);
        expect(standings.map((s) => s.userId)).toEqual([
            first.id,
            third.id,
            second.id,
        ]);

        // The contest has not ended yet, so no champion badge is awarded.
        const awarded = await testDb()
            .select()
            .from(usersToBadges)
            .where(eq(usersToBadges.userId, first.id));
        expect(awarded).toHaveLength(0);
    });

    it("awards the champion badge only after the contest ends with a positive score", async () => {
        const now = Date.now();
        const [contest] = await testDb()
            .insert(weeklyContests)
            .values({
                title: "Завршен натпревар",
                startsAt: new Date(now - 7_200_000),
                endsAt: new Date(now - 3_600_000),
                durationSeconds: 600,
                rounds: [],
            })
            .returning();
        const winner = await createUser();

        await testDb()
            .insert(contestEntries)
            .values({
                contestId: contest.id,
                userId: winner.id,
                startedAt: new Date(now - 7_000_000),
                finishedAt: new Date(now - 6_900_000),
                score: 500,
            });

        const standings = await getContestStandings(testDb(), contest.id);
        expect(standings[0].userId).toBe(winner.id);

        const awarded = await testDb()
            .select({ name: badges.name })
            .from(usersToBadges)
            .innerJoin(badges, eq(usersToBadges.badgeId, badges.id))
            .where(eq(usersToBadges.userId, winner.id));
        expect(awarded.map((b) => b.name)).toContain("Шампион на неделата");
    });

    it("does not award the champion badge for a zero score", async () => {
        const now = Date.now();
        const [contest] = await testDb()
            .insert(weeklyContests)
            .values({
                title: "Завршен без поени",
                startsAt: new Date(now - 7_200_000),
                endsAt: new Date(now - 3_600_000),
                durationSeconds: 600,
                rounds: [],
            })
            .returning();
        const player = await createUser();

        await testDb()
            .insert(contestEntries)
            .values({
                contestId: contest.id,
                userId: player.id,
                startedAt: new Date(now - 7_000_000),
                finishedAt: new Date(now - 6_900_000),
                score: 0,
            });

        const standings = await getContestStandings(testDb(), contest.id);
        expect(standings).toHaveLength(1);

        const awarded = await testDb()
            .select()
            .from(usersToBadges)
            .where(eq(usersToBadges.userId, player.id));
        expect(awarded).toHaveLength(0);
    });
});
