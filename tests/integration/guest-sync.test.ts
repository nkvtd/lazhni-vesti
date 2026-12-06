import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, expect, it } from "vitest";
import { syncAnonSessionToDb } from "../../src/database/drizzle/queries/gameplay";
import { getMkDateString } from "../../src/database/drizzle/queries/util";
import {
    badges,
    dailyChallenges,
    gameSessions,
    type HeadlineBlankItem,
    user,
    usersToBadges,
} from "../../src/database/drizzle/schema";
import {
    createUser,
    describeDb,
    migrateTestDb,
    testDb,
    truncateAll,
} from "./helpers/db";

const blanks: HeadlineBlankItem[] = [
    {
        index: 0,
        answer: "донесе",
        hint: "глагол за одобрување",
        decoys: ["одби", "предложи", "повлече"],
    },
    {
        index: 1,
        answer: "нов",
        hint: "придавка",
        decoys: ["стар", "лош", "голем"],
    },
];

async function insertChallenge() {
    const [row] = await testDb()
        .insert(dailyChallenges)
        .values({
            playDate: getMkDateString(),
            originalTitle: "Оригиналниот наслов",
            templateTitle: "Владата {{0}} {{1}} закон",
            sourceName: "Тест портал",
            sourceUrl: `https://example.com/${crypto.randomUUID()}`,
            blanks,
        })
        .returning();
    return row;
}

describeDb("guest session sync", () => {
    beforeAll(migrateTestDb);
    beforeEach(truncateAll);

    it("ignores a tampered revealedAnswer", async () => {
        const challenge = await insertChallenge();
        const player = await createUser();

        await syncAnonSessionToDb(testDb(), player.id, {
            challengeId: challenge.id,
            wrongGuessesCount: 0,
            hintsUsedCount: 0,
            progress: {
                "0": {
                    solved: true,
                    hintUsed: false,
                    wrongAttempts: 0,
                    revealedAnswer: "донесее",
                },
            },
        });

        const [session] = await testDb()
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.userId, player.id));
        expect(session.progress["0"].solved).toBe(false);
        expect(session.progress["0"].revealedAnswer).toBeUndefined();
        expect(session.completed).toBe(false);

        const [row] = await testDb()
            .select()
            .from(user)
            .where(eq(user.id, player.id));
        expect(row.totalPoints).toBe(0);
    });

    it("rejects a claimed free assist below three misses", async () => {
        const challenge = await insertChallenge();
        const player = await createUser();

        await syncAnonSessionToDb(testDb(), player.id, {
            challengeId: challenge.id,
            wrongGuessesCount: 1,
            hintsUsedCount: 0,
            progress: {
                "0": {
                    solved: false,
                    hintUsed: false,
                    wrongAttempts: 1,
                },
            },
            freeAssists: [0],
        });

        const [session] = await testDb()
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.userId, player.id));
        expect(session.usedLifelines?.freeAssists).toEqual([]);
    });

    it("awards points, streak and badge on a legit win", async () => {
        const challenge = await insertChallenge();
        const player = await createUser();

        await syncAnonSessionToDb(testDb(), player.id, {
            challengeId: challenge.id,
            wrongGuessesCount: 0,
            hintsUsedCount: 0,
            progress: {
                "0": {
                    solved: true,
                    hintUsed: false,
                    wrongAttempts: 0,
                    revealedAnswer: "донесе",
                },
                "1": {
                    solved: true,
                    hintUsed: false,
                    wrongAttempts: 0,
                    revealedAnswer: "нов",
                },
            },
        });

        const [session] = await testDb()
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.userId, player.id));
        expect(session.completed).toBe(true);
        expect(session.score).toBe(850);

        const [row] = await testDb()
            .select()
            .from(user)
            .where(eq(user.id, player.id));
        expect(row.totalPoints).toBe(850);
        expect(row.currentStreak).toBe(1);

        const wonBadges = await testDb()
            .select({ name: badges.name })
            .from(usersToBadges)
            .innerJoin(badges, eq(usersToBadges.badgeId, badges.id))
            .where(eq(usersToBadges.userId, player.id));
        expect(wonBadges.map((b) => b.name)).toContain("Без помош");
    });

    it("is idempotent on a second sync", async () => {
        const challenge = await insertChallenge();
        const player = await createUser();
        const payload = {
            challengeId: challenge.id,
            wrongGuessesCount: 0,
            hintsUsedCount: 0,
            progress: {
                "0": {
                    solved: true,
                    hintUsed: false,
                    wrongAttempts: 0,
                    revealedAnswer: "донесе",
                },
                "1": {
                    solved: true,
                    hintUsed: false,
                    wrongAttempts: 0,
                    revealedAnswer: "нов",
                },
            },
        };

        await syncAnonSessionToDb(testDb(), player.id, payload);
        await syncAnonSessionToDb(testDb(), player.id, payload);

        const sessions = await testDb()
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.userId, player.id));
        expect(sessions).toHaveLength(1);

        const [row] = await testDb()
            .select()
            .from(user)
            .where(eq(user.id, player.id));
        expect(row.totalPoints).toBe(850);
        expect(row.currentStreak).toBe(1);
    });
});
