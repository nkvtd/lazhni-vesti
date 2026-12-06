import { describe, expect, it } from "vitest";
import {
    checkTimeMachineEligibilityPure,
    computeActiveStreakFromDates,
} from "../../src/database/drizzle/queries/gamification";

describe("computeActiveStreakFromDates — Equivalence Partitioning / Boundary Value Analysis", () => {
    it.each([
        // [today, wonDates, expected]
        ["2026-01-05", [], 0],
        ["2026-01-05", ["2026-01-05"], 1],
        // Active streak is preserved when only yesterday was won.
        ["2026-01-05", ["2026-01-04"], 1],
        // A gap of two days breaks the streak.
        ["2026-01-05", ["2026-01-03"], 0],
        [
            "2026-01-05",
            [
                "2026-01-05",
                "2026-01-04",
                "2026-01-03",
                "2026-01-02",
                "2026-01-01",
                "2025-12-31",
                "2025-12-30",
            ],
            7,
        ],
        ["2026-01-05", ["2026-01-05", "2026-01-04", "2026-01-02"], 2],
        ["2026-03-02", ["2026-03-02", "2026-03-01", "2026-02-28"], 3],
        ["2024-03-01", ["2024-03-01", "2024-02-29"], 2],
        ["2026-01-05", ["2026-01-06", "2026-01-05"], 1],
    ])("today %s with %j -> %i", (today, dates, expected) => {
        expect(computeActiveStreakFromDates(new Set(dates), today)).toBe(
            expected,
        );
    });
});

describe("checkTimeMachineEligibilityPure — Decision Table", () => {
    const today = "2026-03-10";

    const cases: Array<{
        name: string;
        input: {
            totalPoints: number;
            usedThisMonth: number;
            wonDates: string[];
            playDate: string;
        };
        expected: Record<string, unknown>;
    }> = [
        {
            name: "today is not an archive challenge",
            input: {
                totalPoints: 5000,
                usedThisMonth: 0,
                wonDates: [],
                playDate: today,
            },
            expected: { eligible: false, reason: "Не е архивски предизвик." },
        },
        {
            name: "future date is not an archive challenge",
            input: {
                totalPoints: 5000,
                usedThisMonth: 0,
                wonDates: [],
                playDate: "2026-03-11",
            },
            expected: { eligible: false, reason: "Не е архивски предизвик." },
        },
        {
            name: "date check precedes the monthly-limit check",
            input: {
                totalPoints: 5000,
                usedThisMonth: 2,
                wonDates: [],
                playDate: today,
            },
            expected: { eligible: false, reason: "Не е архивски предизвик." },
        },
        {
            name: "past date that bridges the running streak is eligible",
            input: {
                totalPoints: 2000,
                usedThisMonth: 1,
                wonDates: ["2026-03-10", "2026-03-09"],
                playDate: "2026-03-08",
            },
            expected: { eligible: true, cost: 1500, remainingUses: 1 },
        },
        {
            name: "monthly limit reached",
            input: {
                totalPoints: 2000,
                usedThisMonth: 2,
                wonDates: ["2026-03-10", "2026-03-09"],
                playDate: "2026-03-08",
            },
            expected: {
                eligible: false,
                reason: "Го искористивте месечниот лимит за Time Machine (2/2).",
            },
        },
        {
            name: "one point short of the cost",
            input: {
                totalPoints: 1499,
                usedThisMonth: 0,
                wonDates: ["2026-03-10", "2026-03-09"],
                playDate: "2026-03-08",
            },
            expected: {
                eligible: false,
                reason: "Потребни се 1500 поени за Time Machine.",
            },
        },
        {
            name: "exactly the cost is eligible",
            input: {
                totalPoints: 1500,
                usedThisMonth: 0,
                wonDates: ["2026-03-10", "2026-03-09"],
                playDate: "2026-03-08",
            },
            expected: { eligible: true, cost: 1500, remainingUses: 2 },
        },
        {
            name: "date already won",
            input: {
                totalPoints: 2000,
                usedThisMonth: 0,
                wonDates: ["2026-03-08"],
                playDate: "2026-03-08",
            },
            expected: {
                eligible: false,
                reason: "Веќе го имате освоено овој ден.",
            },
        },
        {
            name: "current-month date counts towards the monthly badge",
            input: {
                totalPoints: 2000,
                usedThisMonth: 0,
                wonDates: [],
                playDate: "2026-03-01",
            },
            expected: { eligible: true, cost: 1500, remainingUses: 2 },
        },
        {
            // The gap 03-01..03-07 means 02-28 does not extend the run.
            name: "older date that does not extend the run is rejected",
            input: {
                totalPoints: 2000,
                usedThisMonth: 0,
                wonDates: ["2026-03-10", "2026-03-09", "2026-03-08"],
                playDate: "2026-02-28",
            },
            expected: {
                eligible: false,
                reason: "Овој датум не поправа активен streak ниту тековен месечен беџ.",
            },
        },
        {
            name: "older date that bridges a complete run is eligible",
            input: {
                totalPoints: 2000,
                usedThisMonth: 0,
                wonDates: [
                    "2026-03-10",
                    "2026-03-09",
                    "2026-03-08",
                    "2026-03-07",
                    "2026-03-06",
                    "2026-03-05",
                    "2026-03-04",
                    "2026-03-03",
                    "2026-03-02",
                    "2026-03-01",
                ],
                playDate: "2026-02-28",
            },
            expected: { eligible: true, cost: 1500, remainingUses: 2 },
        },
        {
            name: "older isolated date helps neither streak nor badge",
            input: {
                totalPoints: 2000,
                usedThisMonth: 0,
                wonDates: ["2026-03-10"],
                playDate: "2026-02-15",
            },
            expected: {
                eligible: false,
                reason: "Овој датум не поправа активен streak ниту тековен месечен беџ.",
            },
        },
    ];

    it.each(cases)("$name", ({ input, expected }) => {
        expect(
            checkTimeMachineEligibilityPure({
                ...input,
                wonDates: new Set(input.wonDates),
                today,
            }),
        ).toMatchObject(expected);
    });
});
