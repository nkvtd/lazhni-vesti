const MONTHS_MK = [
    "јануари",
    "февруари",
    "март",
    "април",
    "мај",
    "јуни",
    "јули",
    "август",
    "септември",
    "октомври",
    "ноември",
    "декември",
] as const;

export function formatMkDate(dateStr: string): string {
    const [y, m, d] = dateStr.split("-").map(Number);
    if (!y || !(m >= 1 && m <= 12) || !d) return dateStr;
    return `${d} ${MONTHS_MK[m - 1]} ${y}`;
}

function tzParts(date: Date, timeZone: string): Record<string, string> {
    const parts: Record<string, string> = {};
    for (const p of new Intl.DateTimeFormat("en-CA", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    }).formatToParts(date)) {
        parts[p.type] = p.value;
    }
    return parts;
}

export function formatIsoDate(iso: string | Date): string {
    const d = typeof iso === "string" ? new Date(iso) : iso;
    const p = tzParts(d, "UTC");
    return `${p.day}.${p.month}.${p.year} г.`;
}

export function formatMkDateTime(iso: string | Date): string {
    const d = typeof iso === "string" ? new Date(iso) : iso;
    const p = tzParts(d, "Europe/Skopje");
    return `${p.day}.${p.month}.${p.year} г., ${p.hour}:${p.minute}`;
}
