import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, expect, it } from "vitest";
import { handleGuessOrHint } from "../../src/database/drizzle/queries/gameplay";
import { getMkDateString } from "../../src/database/drizzle/queries/util";
import {
    dailyChallenges,
    gameSessions,
    type HeadlineBlankItem,
    timeMachineLogs,
    user,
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

function yesterday(): string {
    const date = new Date(`${getMkDateString()}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 1);
    return date.toISOString().slice(0, 10);
}

async function insertPastChallenge() {
    const playDate = yesterday();
    const [row] = await testDb()
        .insert(dailyChallenges)
        .values({
            playDate,
            originalTitle: "Оригиналниот наслов",
            templateTitle: "Владата {{0}} {{1}} закон",
            sourceName: "Тест портал",
            sourceUrl: `https://example.com/${playDate}`,
            blanks,
            techniqueId: "technique-1",
            realityCheck: { summaries: ["Точно", "Неточно"], correctIndex: 0 },
        })
        .returning();
    return row;
}

describeDb("time machine", () => {
    beforeAll(migrateTestDb);
    beforeEach(truncateAll);

    it("charges exactly 1500 points and logs the win on an eligible past day", async () => {
        const challenge = await insertPastChallenge();
        const player = await createUser({ totalPoints: 5000 });

        for (const blank of blanks) {
            const result = await handleGuessOrHint(testDb(), {
                userId: player.id,
                challengeId: challenge.id,
                blankIndex: blank.index,
                guess: blank.answer,
            });
            if (!result || "error" in result)
                throw new Error("unexpected result");
        }

        const logs = await testDb()
            .select()
            .from(timeMachineLogs)
            .where(eq(timeMachineLogs.userId, player.id));
        expect(logs).toHaveLength(1);
        expect(logs[0].targetDate).toBe(challenge.playDate);
        expect(logs[0].pointsSpent).toBe(1500);

        const [row] = await testDb()
            .select()
            .from(user)
            .where(eq(user.id, player.id));
        expect(row.totalPoints).toBe(4350); // 5000 + 850 - 1500
        expect(row.currentStreak).toBe(1);
    });

    it("charges nothing when the past challenge is lost", async () => {
        const challenge = await insertPastChallenge();
        const player = await createUser({ totalPoints: 5000 });

        // 29 historical misses put the round at score 10, so one more miss ends it at 0.
        await testDb().insert(gameSessions).values({
            userId: player.id,
            challengeId: challenge.id,
            score: 10,
            wrongGuessesCount: 29,
            progress: {},
        });

        const result = await handleGuessOrHint(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            blankIndex: 0,
            guess: "погрешно",
        });
        if (!result || "error" in result) throw new Error("unexpected result");
        expect(result.completed).toBe(true);
        expect(result.won).toBe(false);

        const logs = await testDb()
            .select()
            .from(timeMachineLogs)
            .where(eq(timeMachineLogs.userId, player.id));
        expect(logs).toHaveLength(0);

        const [row] = await testDb()
            .select()
            .from(user)
            .where(eq(user.id, player.id));
        expect(row.totalPoints).toBe(5000);
    });

    it("downgrades to free play when points drop below 1500 mid-game", async () => {
        const challenge = await insertPastChallenge();
        const player = await createUser({ totalPoints: 5000 });

        await handleGuessOrHint(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            blankIndex: 0,
            guess: blanks[0].answer,
        });

        await testDb()
            .update(user)
            .set({ totalPoints: 100 })
            .where(eq(user.id, player.id));

        const result = await handleGuessOrHint(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            blankIndex: 1,
            guess: blanks[1].answer,
        });
        if (!result || "error" in result) throw new Error("unexpected result");
        expect(result.completed).toBe(true);
        expect(result.won).toBe(true);
        expect(result.realityCheck).toBeNull();

        const [session] = await testDb()
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.userId, player.id));
        expect(session.isFreePlay).toBe(true);

        const logs = await testDb()
            .select()
            .from(timeMachineLogs)
            .where(eq(timeMachineLogs.userId, player.id));
        expect(logs).toHaveLength(0);

        const [row] = await testDb()
            .select()
            .from(user)
            .where(eq(user.id, player.id));
        expect(row.totalPoints).toBe(100);
    });
});
