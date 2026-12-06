import { describe, expect, it } from "vitest";
import {
    buildOptions,
    countLifelines,
} from "../../src/database/drizzle/queries/gameplay";
import type { HeadlineBlankItem } from "../../src/database/drizzle/schema/articles";

const blank: HeadlineBlankItem = {
    index: 0,
    answer: "донесе",
    hint: "глагол за одобрување",
    decoys: ["одби", "предложи", "повлече"],
};

describe("buildOptions — Equivalence Partitioning", () => {
    it("is deterministic for the same seed", () => {
        expect(buildOptions(42, blank)).toEqual(buildOptions(42, blank));
    });

    it("changes order for at least one other seed", () => {
        const baseline = buildOptions(0, blank);
        const variants = Array.from({ length: 16 }, (_, seed) =>
            buildOptions(seed, blank),
        );
        expect(variants.some((v) => v?.join() !== baseline?.join())).toBe(true);
    });

    it("returns the answer plus 3 unique decoys", () => {
        const options = buildOptions(7, blank);
        expect(options).not.toBeNull();
        expect(options).toHaveLength(4);
        expect(new Set(options).size).toBe(4);
        expect(options).toContain("донесе");
    });

    it("drops decoys that equal the answer, keeping exactly one answer", () => {
        const options = buildOptions(7, {
            ...blank,
            decoys: ["Донесе", "одби", "предложи", "повлече"],
        });
        expect(options?.filter((o) => o.toLowerCase() === "донесе")).toEqual([
            "донесе",
        ]);
    });

    it.each([
        ["two unique decoys", ["одби", "предложи"]],
        ["duplicate decoys", ["одби", "одби", "предложи"]],
        ["a decoy equal to the answer", ["донесе", "одби", "предложи"]],
        ["a whitespace decoy", ["одби", " ", "предложи"]],
    ])("returns null for %s", (_name, decoys) => {
        expect(buildOptions(7, { ...blank, decoys })).toBeNull();
    });
});

describe("countLifelines — Equivalence Partitioning", () => {
    it("deduplicates revealed positions and ignores free assists", () => {
        expect(
            countLifelines({
                revealedLetters: { "0": [0, 0, 2], "1": [3] },
                optionsUnlocked: [0, 1],
                freeAssists: [2],
            }),
        ).toEqual({ letters: 3, options: 2 });
    });

    it("counts nothing when only free assists were granted", () => {
        expect(
            countLifelines({
                revealedLetters: {},
                optionsUnlocked: [],
                freeAssists: [0],
            }),
        ).toEqual({ letters: 0, options: 0 });
    });
});
