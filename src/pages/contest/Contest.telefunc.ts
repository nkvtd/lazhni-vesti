import { Abort, getContext } from "telefunc";
import {
    type ContestMoveResult,
    type ContestRunState,
    getContestStandings,
    revealContestLetter,
    startContestEntry,
    submitContestGuess,
    unlockContestOptions,
} from "../../database/drizzle/queries/contests";

function requireUser() {
    const ctx = getContext();
    if (!ctx.user) throw Abort("Мора да сте најавени.");
    return { db: ctx.db, user: ctx.user };
}

export async function onStartContest(
    contestId: number,
): Promise<{ run: ContestRunState }> {
    const { db, user } = requireUser();
    const result = await startContestEntry(db, user.id, contestId);
    if ("error" in result) throw Abort(result.error);
    return { run: result.run };
}

export async function onContestGuess(
    contestId: number,
    blankIndex: number,
    guess: string,
): Promise<ContestMoveResult> {
    const { db, user } = requireUser();
    const result = await submitContestGuess(db, {
        userId: user.id,
        contestId,
        blankIndex,
        guess,
    });
    if ("error" in result) throw Abort(result.error);
    return "expired" in result ? { run: result.run } : result;
}

export async function onContestRevealLetter(
    contestId: number,
    blankIndex: number,
): Promise<ContestMoveResult> {
    const { db, user } = requireUser();
    const result = await revealContestLetter(db, {
        userId: user.id,
        contestId,
        blankIndex,
    });
    if ("error" in result) throw Abort(result.error);
    return "expired" in result ? { run: result.run } : result;
}

export async function onContestUnlockOptions(
    contestId: number,
    blankIndex: number,
    autoAssist?: boolean,
): Promise<ContestMoveResult> {
    const { db, user } = requireUser();
    const result = await unlockContestOptions(db, {
        userId: user.id,
        contestId,
        blankIndex,
        autoAssist,
    });
    if ("error" in result) throw Abort(result.error);
    return "expired" in result ? { run: result.run } : result;
}

export async function onGetContestStandings(contestId: number) {
    const { db } = getContext();
    return getContestStandings(db, contestId);
}
