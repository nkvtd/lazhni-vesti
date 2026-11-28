export function getMkDateString(date: Date = new Date()): string {
    const parts: Record<string, string> = {};
    for (const p of new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Skopje",
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date)) {
        parts[p.type] = p.value;
    }
    return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isValidDateString(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function getStartOfMonth(date = new Date()): Date {
    const [year, month] = getMkDateString(date).split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, 1));
}

export function getStartOfWeekDateString(date = new Date()): string {
    const today = getMkDateString(date);
    const monday = new Date(`${today}T00:00:00Z`);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    return monday.toISOString().slice(0, 10);
}
