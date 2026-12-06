import { describe, expect, it } from "vitest";
import {
    getMkDateString,
    getStartOfWeekDateString,
    isValidDateString,
} from "../../src/database/drizzle/queries/util";
import {
    formatIsoDate,
    formatMkDate,
    formatMkDateTime,
    getSkopjeDateString,
    secondsUntilSkopjeMidnight,
} from "../../src/utils/format";

describe("formatMkDate — Equivalence Partitioning", () => {
    it.each([
        ["2026-01-05", "5 јануари 2026"],
        ["2026-12-31", "31 декември 2026"],
    ])("formats %s", (input, expected) => {
        expect(formatMkDate(input)).toBe(expected);
    });

    it.each(["2026-13-01", "bad", ""])(
        "returns invalid input %j unchanged",
        (input) => {
            expect(formatMkDate(input)).toBe(input);
        },
    );
});

describe("formatIsoDate — UTC formatting", () => {
    it("formats a string in UTC", () => {
        expect(formatIsoDate("2026-01-05T23:30:00Z")).toBe("05.01.2026 г.");
    });

    it("accepts a Date", () => {
        expect(formatIsoDate(new Date("2026-01-05T23:30:00Z"))).toBe(
            "05.01.2026 г.",
        );
    });
});

describe("formatMkDateTime — Europe/Skopje timezone", () => {
    it("applies the winter offset (UTC+1)", () => {
        expect(formatMkDateTime("2026-01-05T23:30:00Z")).toBe(
            "06.01.2026 г., 00:30",
        );
    });

    it("applies the summer offset (UTC+2)", () => {
        expect(formatMkDateTime("2026-07-15T22:30:00Z")).toBe(
            "16.07.2026 г., 00:30",
        );
    });
});

describe("getSkopjeDateString — day rollover boundary", () => {
    it.each([
        [new Date("2026-07-15T22:30:00Z"), "2026-07-16"],
        [new Date("2026-12-06T23:00:00Z"), "2026-12-07"],
        [new Date("2026-01-05T22:00:00Z"), "2026-01-05"],
    ])("%s -> %s", (date, expected) => {
        expect(getSkopjeDateString(date)).toBe(expected);
    });
});

describe("secondsUntilSkopjeMidnight — Boundary Value Analysis", () => {
    it.each([
        [new Date("2026-01-05T23:00:00Z"), 86400], // exactly 00:00:00 Skopje
        [new Date("2026-07-15T22:30:00Z"), 84600], // 00:30:00 Skopje
        [new Date("2026-01-05T22:59:59Z"), 1], // 23:59:59 Skopje
    ])("%s -> %i", (date, expected) => {
        expect(secondsUntilSkopjeMidnight(date)).toBe(expected);
    });
});

describe("getMkDateString — Europe/Skopje date", () => {
    it.each([
        [new Date("2026-07-15T22:30:00Z"), "2026-07-16"],
        [new Date("2026-12-06T23:00:00Z"), "2026-12-07"],
    ])("%s -> %s", (date, expected) => {
        expect(getMkDateString(date)).toBe(expected);
    });
});

describe("isValidDateString — Equivalence Partitioning", () => {
    it.each([
        ["2026-01-05", true],
        ["2026-1-5", false],
        ["26-01-05", false],
        ["2026/01/05", false],
        ["", false],
    ])("%j -> %s", (input, expected) => {
        expect(isValidDateString(input)).toBe(expected);
    });
});

describe("getStartOfWeekDateString — Monday alignment (Europe/Skopje)", () => {
    it.each([
        [new Date("2026-12-06T12:00:00Z"), "2026-11-30"], // Sunday
        [new Date("2026-11-30T23:30:00Z"), "2026-11-30"], // Tue 00:30 Skopje
        [new Date("2026-12-05T23:00:00Z"), "2026-11-30"], // Sunday 00:00 Skopje
        [new Date("2026-11-30T00:00:00Z"), "2026-11-30"], // Monday
        [new Date("2027-01-03T12:00:00Z"), "2026-12-28"], // Sunday, year boundary
        // Sunday 23:30 UTC is already Monday 01:30 in Skopje.
        [new Date("2026-07-12T23:30:00Z"), "2026-07-13"],
    ])("%s -> %s", (date, expected) => {
        expect(getStartOfWeekDateString(date)).toBe(expected);
    });
});
