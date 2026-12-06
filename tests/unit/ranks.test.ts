import { describe, expect, it } from "vitest";
import { getCareerRank } from "../../src/utils/ranks";

describe("getCareerRank — Boundary Value Analysis", () => {
    it.each([
        // [points, title, nextTitle, pointsToNext]
        [-10, "Приправник", "Теренски репортер", 1000],
        [0, "Приправник", "Теренски репортер", 1000],
        [Number.NaN, "Приправник", "Теренски репортер", 1000],
        [999, "Приправник", "Теренски репортер", 1],
        [1000, "Теренски репортер", "Дежурен уредник", 2000],
        [2999, "Теренски репортер", "Дежурен уредник", 1],
        [3000, "Дежурен уредник", "Главен уредник", 4000],
        [6999, "Дежурен уредник", "Главен уредник", 1],
        [7000, "Главен уредник", "Медиумски магнат", 8000],
        [14999, "Главен уредник", "Медиумски магнат", 1],
        [15000, "Медиумски магнат", null, null],
        [50000, "Медиумски магнат", null, null],
    ])(
        "points %s -> %s / %s / %s",
        (points, title, nextTitle, pointsToNext) => {
            expect(getCareerRank(points)).toEqual({
                title,
                nextTitle,
                pointsToNext,
            });
        },
    );
});
