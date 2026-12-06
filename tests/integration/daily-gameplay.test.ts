// Fixtures use the real Europe/Skopje date, so a run that crosses local midnight mid-test can fail.
import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, expect, it } from "vitest";
import { getChallengeForClient } from "../../src/database/drizzle/queries/challenges";
import {
    handleGuessOrHint,
    revealLetter,
    submitRealityCheck,
    unlockOptions,
} from "../../src/database/drizzle/queries/gameplay";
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

async function insertChallenge(playDate: string) {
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
            realityCheck: { summaries: ["Точно", "Неточно"], correctIndex: 1 },
        })
        .returning();
    return row;
}

describeDb("daily gameplay", () => {
    beforeAll(migrateTestDb);
    beforeEach(truncateAll);

    it("masks answers, title, source and phase-2 data before completion", async () => {
        const challenge = await insertChallenge(getMkDateString());

        const client = await getChallengeForClient(
            testDb(),
            challenge.playDate,
        );

        expect(client).not.toBeNull();
        expect(client?.sourceUrl).toBeUndefined();
        expect(client?.originalTitle).toBeUndefined();
        expect(client?.techniqueId).toBeUndefined();
        expect(client?.realityCheck).toBeUndefined();
        expect(client?.blanks[0].revealedAnswer).toBeUndefined();
        expect(client?.blanks[0].revealedHint).toBeUndefined();
        expect(client?.blanks[0].answerLength).toBe("донесе".length);
    });

    it("updates session score and eliminated decoys", async () => {
        const challenge = await insertChallenge(getMkDateString());
        const player = await createUser();

        await unlockOptions(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            blankIndex: 0,
        });
        const result = await handleGuessOrHint(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            blankIndex: 0,
            guess: "одби",
        });
        if (!result || "error" in result) throw new Error("unexpected result");

        // 850 - 80 options; the first miss is free.
        expect(result.score).toBe(770);
        expect(result.eliminatedOptions).toContain("одби");

        const [session] = await testDb()
            .select()
            .from(gameSessions)
            .where(
                and(
                    eq(gameSessions.userId, player.id),
                    eq(gameSessions.challengeId, challenge.id),
                ),
            );
        expect(session.score).toBe(770);
        expect(session.usedLifelines?.eliminatedOptions?.["0"]).toContain(
            "одби",
        );
        expect(session.usedLifelines?.optionsUnlocked).toEqual([0]);
    });

    it("reveals a letter and unlocks paid options", async () => {
        const challenge = await insertChallenge(getMkDateString());
        const player = await createUser();

        const reveal = await revealLetter(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            blankIndex: 0,
        });
        if (!reveal || "error" in reveal) throw new Error("unexpected result");
        expect(reveal.position).toBe(0);
        expect(reveal.char).toBe("д");
        expect(reveal.score).toBe(810); // 850 - 40

        const unlock = await unlockOptions(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            blankIndex: 1,
        });
        if (!unlock || "error" in unlock) throw new Error("unexpected result");
        expect(unlock.options).toHaveLength(4);
        expect(unlock.score).toBe(730); // 810 - 80

        const [session] = await testDb()
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.userId, player.id));
        expect(session.usedLifelines?.revealedLetters["0"]).toEqual([0]);
        expect(session.usedLifelines?.optionsUnlocked).toEqual([1]);
    });

    it("grants a free option assist after three misses", async () => {
        const challenge = await insertChallenge(getMkDateString());
        const player = await createUser();

        for (const guess of ["стар", "лош", "голем"]) {
            await handleGuessOrHint(testDb(), {
                userId: player.id,
                challengeId: challenge.id,
                blankIndex: 1,
                guess,
            });
        }

        const unlock = await unlockOptions(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            blankIndex: 1,
            autoAssist: true,
        });
        if (!unlock || "error" in unlock) throw new Error("unexpected result");

        // 850 - 2*30 for the misses; the free assist costs nothing.
        expect(unlock.score).toBe(790);
        expect(unlock.options.map((o) => o.toLowerCase()).sort()).toEqual([
            "голем",
            "лош",
            "нов",
            "стар",
        ]);

        const [session] = await testDb()
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.userId, player.id));
        expect(session.usedLifelines?.freeAssists).toEqual([1]);
        expect(session.usedLifelines?.optionsUnlocked).toEqual([]);
    });

    it("awards points, streak and the no-help badge on a clean win", async () => {
        const challenge = await insertChallenge(getMkDateString());
        const player = await createUser();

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

        const [row] = await testDb()
            .select()
            .from(user)
            .where(eq(user.id, player.id));
        expect(row.totalPoints).toBe(850);
        expect(row.currentStreak).toBe(1);
        expect(row.longestStreak).toBe(1);
        expect(row.lastPlayedDate).toBe(challenge.playDate);

        const wonBadges = await testDb()
            .select({ name: badges.name })
            .from(usersToBadges)
            .innerJoin(badges, eq(usersToBadges.badgeId, badges.id))
            .where(eq(usersToBadges.userId, player.id));
        expect(wonBadges.map((b) => b.name)).toContain("Без помош");
    });

    it("adds exactly 150 for the reality check and is idempotent", async () => {
        const challenge = await insertChallenge(getMkDateString());
        const player = await createUser();

        for (const blank of blanks) {
            await handleGuessOrHint(testDb(), {
                userId: player.id,
                challengeId: challenge.id,
                blankIndex: blank.index,
                guess: blank.answer,
            });
        }

        const before = await getChallengeForClient(
            testDb(),
            challenge.playDate,
            player.id,
        );
        expect(before?.realityCheck).toEqual({
            summaries: ["Точно", "Неточно"],
            correctIndex: null,
        });
        expect(before?.techniqueId).toBeNull();

        const first = await submitRealityCheck(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            choiceIndex: 1,
        });
        if (!first || "error" in first) throw new Error("unexpected result");
        expect(first.correct).toBe(true);
        expect(first.alreadyAnswered).toBe(false);

        let [session] = await testDb()
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.userId, player.id));
        let [row] = await testDb()
            .select()
            .from(user)
            .where(eq(user.id, player.id));
        expect(session.score).toBe(1000); // 850 + 150
        expect(row.totalPoints).toBe(1000);

        const repeat = await submitRealityCheck(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            choiceIndex: 1,
        });
        if (!repeat || "error" in repeat) throw new Error("unexpected result");
        expect(repeat.alreadyAnswered).toBe(true);

        [session] = await testDb()
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.userId, player.id));
        [row] = await testDb()
            .select()
            .from(user)
            .where(eq(user.id, player.id));
        expect(session.score).toBe(1000);
        expect(row.totalPoints).toBe(1000);

        const wonBadges = await testDb()
            .select({ name: badges.name })
            .from(usersToBadges)
            .innerJoin(badges, eq(usersToBadges.badgeId, badges.id))
            .where(eq(usersToBadges.userId, player.id));
        expect(wonBadges.map((b) => b.name)).toContain("Факт-чекер");
    });

    it("rejects a future-date challenge", async () => {
        const tomorrow = getMkDateString(
            new Date(Date.now() + 24 * 60 * 60 * 1000),
        );
        const challenge = await insertChallenge(tomorrow);
        const player = await createUser();

        const result = await handleGuessOrHint(testDb(), {
            userId: player.id,
            challengeId: challenge.id,
            blankIndex: 0,
            guess: "донесе",
        });
        expect(result).toBeNull();
    });
});
