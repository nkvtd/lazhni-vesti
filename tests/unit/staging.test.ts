import { describe, expect, it } from "vitest";
import { validateSingleWordBlanks } from "../../src/database/drizzle/queries/staging";
import type { HeadlineBlankItem } from "../../src/database/drizzle/schema/articles";

const validBlank: HeadlineBlankItem = {
    index: 0,
    answer: "донесе",
    hint: "глагол за одобрување",
    decoys: ["одби", "предложи", "повлече"],
};

describe("validateSingleWordBlanks — Equivalence Partitioning", () => {
    it("accepts a valid template", () => {
        expect(
            validateSingleWordBlanks("Владата {{0}} нов закон", [validBlank]),
        ).toBeNull();
    });

    it("accepts blanks without decoys", () => {
        expect(
            validateSingleWordBlanks("Владата {{0}} нов закон", [
                { index: 0, answer: "донесе", hint: "глагол" },
            ]),
        ).toBeNull();
    });

    it.each([
        ["no blanks", "Наслов", [], "барем едно празно место"],
        [
            "empty answer",
            "Наслов {{0}}",
            [{ ...validBlank, answer: "   " }],
            "нема одговор",
        ],
        [
            "multi-word answer",
            "Наслов {{0}}",
            [{ ...validBlank, answer: "два збора" }],
            "не смее да содржи празни места",
        ],
        [
            "empty hint",
            "Наслов {{0}}",
            [{ ...validBlank, hint: " " }],
            "мора да има хинт",
        ],
        [
            "template without the marker",
            "Наслов",
            [validBlank],
            "не го содржи маркерот",
        ],
        [
            "out-of-range placeholder",
            "Наслов {{0}} и {{1}} и {{5}}",
            [
                validBlank,
                {
                    index: 1,
                    answer: "нов",
                    hint: "придавка",
                    decoys: ["стар", "лош", "голем"],
                },
            ],
            "непостоечки маркер",
        ],
        [
            "two decoys",
            "Наслов {{0}}",
            [{ ...validBlank, decoys: ["одби", "предложи"] }],
            "точно 3 различни еднозборни опции",
        ],
        [
            "duplicate decoys (case-insensitive)",
            "Наслов {{0}}",
            [{ ...validBlank, decoys: ["Одби", "одби", "предложи"] }],
            "точно 3 различни еднозборни опции",
        ],
        [
            "whitespace decoy",
            "Наслов {{0}}",
            [{ ...validBlank, decoys: ["одби", "предложи", "повлече два"] }],
            "точно 3 различни еднозборни опции",
        ],
        [
            "empty decoy",
            "Наслов {{0}}",
            [{ ...validBlank, decoys: ["одби", "", "повлече"] }],
            "точно 3 различни еднозборни опции",
        ],
        [
            "decoy equal to the answer (case-insensitive)",
            "Наслов {{0}}",
            [{ ...validBlank, decoys: ["Донесе", "одби", "предложи"] }],
            "точно 3 различни еднозборни опции",
        ],
    ])("rejects %s", (_name, template, blanks, fragment) => {
        const message = validateSingleWordBlanks(
            template as string,
            blanks as HeadlineBlankItem[],
        );
        expect(message).toContain(fragment as string);
    });
});
