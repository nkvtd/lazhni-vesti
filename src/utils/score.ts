export const PHASE1_MAX_SCORE = 850;
export const PHASE2_BONUS = 150;
export const MAX_SCORE = 1000;
export const WRONG_PENALTY = 30;
export const LETTER_PENALTY = 40;
export const OPTIONS_PENALTY = 80;
export const HINT_PENALTY = 0;

export type LetterFeedbackStatus = "exact" | "misplaced" | "absent";
export type LetterFeedback = { char: string; status: LetterFeedbackStatus };

export function normalizeSingleWord(word: string): string {
    const trimmed = word.trim().toLowerCase();
    if (/\s/.test(trimmed)) return "";
    return trimmed.replace(/[^\p{L}\p{N}-]/gu, "");
}

export function evaluateLetterFeedback(
    guess: string,
    answer: string,
): LetterFeedback[] {
    const g = guess.trim().toLowerCase();
    const a = answer.trim().toLowerCase();
    const feedback: LetterFeedback[] = g
        .split("")
        .map((char) => ({ char, status: "absent" as const }));

    const unaccounted: Record<string, number> = {};
    for (let i = 0; i < a.length; i += 1) {
        if (g[i] === a[i]) {
            feedback[i].status = "exact";
        } else {
            unaccounted[a[i]] = (unaccounted[a[i]] ?? 0) + 1;
        }
    }

    for (let i = 0; i < g.length; i += 1) {
        if (feedback[i].status === "exact") continue;
        const char = g[i];
        if ((unaccounted[char] ?? 0) > 0) {
            feedback[i].status = "misplaced";
            unaccounted[char] -= 1;
        }
    }

    return feedback;
}

export function calculateSessionScoreV2(
    wrongGuessesCount: number,
    lettersRevealedCount: number,
    optionsUnlockedCount: number,
): number {
    return Math.max(
        0,
        PHASE1_MAX_SCORE -
            Math.max(0, wrongGuessesCount - 1) * WRONG_PENALTY -
            lettersRevealedCount * LETTER_PENALTY -
            optionsUnlockedCount * OPTIONS_PENALTY,
    );
}
