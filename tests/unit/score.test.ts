import { describe, expect, it } from "vitest";
import {
    calculateSessionScoreV2,
    evaluateLetterFeedback,
    normalizeSingleWord,
} from "../../src/utils/score";

describe("normalizeSingleWord — Equivalence Partitioning / Boundary Value Analysis", () => {
    it.each([
        ["  ВлаСТ  ", "власт"],
        [" PoLiTIC ", "politic"],
        ["„владата!“", "владата"],
        ["а-б", "а-б"],
        ["влада—та", "владата"],
        ["б", "б"],
    ])("normalizes %j to %j", (input, expected) => {
        expect(normalizeSingleWord(input)).toBe(expected);
    });

    // BVA: empty and whitespace-only are the partitions that must collapse to "".
    it.each(["", "   ", "а б", "а\tb", "а\nb"])(
        'returns "" for %j',
        (input) => {
            expect(normalizeSingleWord(input)).toBe("");
        },
    );
});

describe("evaluateLetterFeedback — Equivalence Partitioning", () => {
    it.each([
        [
            "власт",
            "владата",
            ["exact", "exact", "exact", "absent", "misplaced"],
        ],
        // Duplicate accounting: only one "о" exists in the answer.
        ["оооо", "мост", ["absent", "exact", "absent", "absent"]],
        // The matched "т" is consumed by the exact hit, so the first "т" is absent.
        ["тоот", "мост", ["absent", "exact", "absent", "exact"]],
        ["мост", "мост", ["exact", "exact", "exact", "exact"]],
        ["мо", "мост", ["exact", "exact"]],
    ])("guess %j vs answer %j", (guess, answer, statuses) => {
        expect(
            evaluateLetterFeedback(guess, answer).map((f) => f.status),
        ).toEqual(statuses);
    });

    it("returns the guessed characters in order", () => {
        expect(evaluateLetterFeedback("мо", "мост").map((f) => f.char)).toEqual(
            ["м", "о"],
        );
    });
});

describe("calculateSessionScoreV2 — Boundary Value Analysis", () => {
    it.each([
        // [wrong, letters, options, expected]
        [0, 0, 0, 850],
        [1, 0, 0, 850], // first miss is free
        [2, 0, 0, 820],
        [0, 1, 0, 810],
        [0, 0, 1, 770],
        [2, 10, 5, 20],
        [5, 10, 5, 0], // floor clamp
        [40, 0, 0, 0], // never negative
        [3, 2, 1, 630],
    ])(
        "wrong=%i letters=%i options=%i -> %i",
        (wrong, letters, options, expected) => {
            expect(calculateSessionScoreV2(wrong, letters, options)).toBe(
                expected,
            );
        },
    );
});
