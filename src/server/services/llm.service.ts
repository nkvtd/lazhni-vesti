import OpenAI from "openai";
import type { AiHeadlineProposal } from "../../database/drizzle/schema";
import { MEDIA_TECHNIQUES } from "../../utils/mediaLiteracy";

const TECHNIQUE_IDS = MEDIA_TECHNIQUES.map((t) => t.id);

export class LlmService {
    private readonly client: OpenAI;

    constructor(
        private readonly apiKey: string,
        private readonly model = "gpt-6-luna",
        baseURL = "https://opencode.ai/inference/go/openai/v1",
    ) {
        this.client = new OpenAI({
            apiKey: this.apiKey || "missing-key",
            baseURL,
            timeout: 30_000,
            defaultHeaders: {
                "User-Agent": "lazhni-vesti/1.0",
                "x-opencode-session": "ses_lazhni_vesti_admin",
            },
        });
    }

    async generateProposal(
        headline: string,
        articleBody?: string,
        excerpt?: string,
    ): Promise<AiHeadlineProposal> {
        if (!this.apiKey) {
            throw new Error("Missing OPENAI_API_KEY in environment");
        }

        const grounding = articleBody?.trim() || excerpt?.trim();
        const userContent = grounding
            ? `${headline}\n\nТекст од веста (за фактички контекст):\n${grounding}`
            : headline;

        const requestProposal = async (prompt: string) => {
            const response = await this.client.chat.completions.create({
                model: this.model,
                temperature: 0.2,
                response_format: { type: "json_object" },
                messages: [
                    {
                        role: "system",
                        content:
                            "Ти си сатиричен уредник за играта 'Лажни вести?'. Од дадениот македонски наслов избери 2 до 3 клучни/смешни ПОЕДИНЕЧНИ зборови. " +
                            "СТРОГО ПРАВИЛО: Секој избран збор (answer) мора да биде точно ЕДЕН самостоен збор (без празни места/фрази). Ако сакаш да сокриеш два соседни збора, направи ги како посебни полиња {{0}} {{1}}. " +
                            "Замени ги во насловот со {{0}}, {{1}} итн., и напиши краток сатиричен хинт за секој збор. Хинтот мора да биде сатиричен и да алудира кон реалниот збор. " +
                            "За секој збор дај и 3 ПЛАУЗИБИЛНИ едно-зборовни македонски зборови (decoys), РАЗЛИЧНИ од одговорот — тие служат како погрешни опции. " +
                            "Секој мамец мора да има ТОЧНО ист граматички род, број и определеност како одговорот (род, број и определеност). " +
                            "Секој мамец мора да има ТОЧНО ИСТ број на букви како одговорот за истиот збор — ако одговорот има 7 букви, секој од трите мамци има точно 7 букви. " +
                            "eventContext: 1-2 неутрални реченици што одговараат на прашањето „Што се случи?“. СТРОГО ЗАБРАНЕТО е eventContext да го содржи било кој одговор или неговиот корен. " +
                            `techniqueId: точно едно од следните вредности: ${TECHNIQUE_IDS.map((id) => `"${id}"`).join(", ")}. ` +
                            "realityCheck.summaries: точно 4 кратки описи на „Што навистина пишува во текстот?“. Сите четири мора да бидат во истиот сув, неутрален новинарски тон и со слична должина. Точно еден е фактички точен и поткрепен со текстот на веста, другите три се можни погрешни толкувања или преувеличувања што читателот би ги претпоставил само од насловот. realityCheck.correctIndex е индексот (0-3) на точниот опис. " +
                            'Врати исклучиво JSON објект со формат: { "templateTitle": string, "blanks": [{ "index": number, "answer": string, "hint": string, "decoys": [string, string, string] }], "eventContext": string, "techniqueId": string, "realityCheck": { "summaries": [string, string, string, string], "correctIndex": number } }',
                    },
                    {
                        role: "user",
                        content: prompt,
                    },
                ],
            });

            const content = response.choices?.[0]?.message?.content;
            if (!content) {
                throw new Error("Empty response from LLM");
            }

            const proposal = JSON.parse(content) as AiHeadlineProposal;

            if (!proposal.templateTitle || !Array.isArray(proposal.blanks)) {
                throw new Error("Invalid JSON structure from LLM");
            }

            return proposal;
        };

        let parsed = await requestProposal(userContent);
        let sanitized = this.sanitizeBlanks(parsed);
        if (sanitized.lengthFailures.length > 0) {
            const requirements = sanitized.lengthFailures
                .map(
                    (f) =>
                        `зборот „${f.answer}“ има ${f.expected} букви — секој мамец точно ${f.expected} букви.`,
                )
                .join(" ");
            parsed = await requestProposal(
                `${userContent}\n\nПотребни мамци со ТОЧНА должина: ${requirements}`,
            );
            sanitized = this.sanitizeBlanks(parsed);
            if (sanitized.lengthFailures.length > 0) {
                throw new Error(
                    "AI не генерираше 3 валидни мамци со иста должина како одговорот — обидете се повторно.",
                );
            }
        }

        parsed.blanks = sanitized.proposal;

        parsed.techniqueId = MEDIA_TECHNIQUES.some(
            (t) => t.id === parsed.techniqueId,
        )
            ? parsed.techniqueId
            : undefined;

        const eventContext = parsed.eventContext?.trim();
        if (eventContext) {
            const leaks = parsed.blanks.some(
                (blank) =>
                    blank.answer !== "" &&
                    eventContext
                        .toLowerCase()
                        .includes(blank.answer.toLowerCase()),
            );
            if (leaks) {
                parsed.eventContext = undefined;
                console.warn(
                    "[llm] eventContext leaked an answer word; removed",
                );
            } else {
                parsed.eventContext = eventContext;
            }
        } else {
            parsed.eventContext = undefined;
        }

        const summaries = parsed.realityCheck?.summaries;
        if (Array.isArray(summaries) && summaries.length === 4) {
            const trimmed = summaries.map((s) => String(s ?? "").trim());
            if (trimmed.every(Boolean)) {
                const rawIndex = Number(parsed.realityCheck?.correctIndex);
                parsed.realityCheck = {
                    summaries: trimmed,
                    correctIndex: Number.isFinite(rawIndex)
                        ? Math.min(3, Math.max(0, Math.round(rawIndex)))
                        : 0,
                };
            } else {
                parsed.realityCheck = undefined;
            }
        } else {
            parsed.realityCheck = undefined;
        }

        return parsed;
    }

    private sanitizeBlanks(parsed: AiHeadlineProposal) {
        const normalizeWord = (value: unknown) =>
            String(value ?? "")
                .trim()
                .split(/\s+/)[0]
                .replace(/[^\p{L}\p{N}-]/gu, "");

        const lengthFailures: Array<{ answer: string; expected: number }> = [];
        const proposal = parsed.blanks.map((b, idx) => {
            const answer = normalizeWord(b.answer);
            const seen = new Set<string>([answer.toLowerCase()]);
            const decoys: string[] = [];
            for (const raw of Array.isArray(b.decoys) ? b.decoys : []) {
                const decoy = normalizeWord(raw);
                const key = decoy.toLowerCase();
                if (!decoy || seen.has(key) || decoy.length !== answer.length) {
                    continue;
                }
                seen.add(key);
                decoys.push(decoy);
            }
            if (decoys.length < 3) {
                lengthFailures.push({ answer, expected: answer.length });
            }
            return {
                index: idx,
                answer,
                hint: String(b.hint ?? "").trim(),
                decoys: decoys.slice(0, 3),
            };
        });

        return { proposal, lengthFailures };
    }
}
