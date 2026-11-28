import type { Db } from "../../database/drizzle/db";
import { stagedArticles } from "../../database/drizzle/schema/articles";

export type FeedConfig = {
    name: string;
    url: string;
    type: "rss" | "json";
    jsonMap?: (data: unknown) => Array<{ title: string; url: string }>;
};

const MIN_BODY_LENGTH = 250;

const SOCIAL_HOSTS = [
    "facebook.com",
    "fb.com",
    "fb.me",
    "twitter.com",
    "x.com",
    "instagram.com",
    "youtube.com",
    "youtu.be",
    "t.me",
    "telegram.me",
    "whatsapp.com",
    "play.google.com",
    "apps.apple.com",
    "itunes.apple.com",
    "google.com",
    "fonts.googleapis.com",
    "fonts.gstatic.com",
    "doubleclick.net",
    "googlesyndication.com",
];

const KEYWORDS = [
    "украде",
    "краде",
    "ограбен",
    "уапсен",
    "приведен",
    "полиција",
    "казна",
    "пријава",
    "побегна",
    "избега",
    "бегалец",
    "претрес",
    "разбојништво",
    "крадец",
    "тепачка",
    "истепан",
    "нападна",
    "закана",
    "дрога",
    "кокаин",
    "марихуана",
    "метамфетамин",
    "пијан",
    "пијаница",
    "алкохол",
    "наркотици",
    "мечка",
    "волк",
    "лисица",
    "јарец",
    "коза",
    "магаре",
    "куче",
    "змија",
    "папагал",
    "кокошка",
    "пчели",
    "стадо",
    "свиња",
    "удри",
    "возач",
    "трактор",
    "воз",
    "автобус",
    "такси",
    "таксист",
    "дозвола",
    "чудо",
    "шок",
    "неверојатно",
    "апсурдно",
    "необично",
    "заглави",
    "изгуби",
    "пронајде",
    "ракија",
    "парички",
    "денари",
    "евра",
    "злато",
    "накит",
    "мобилен",
    "телевизор",
    "акумулатор",
    "градоначалник",
    "протест",
    "инспектор",
    "директор",
    "министер",
    "мигранти",
    "поп",
    "крава",
    "овца",
    "крави",
    "овци",
];

export class ScraperService {
    private isRunning = false;

    constructor(
        private readonly db: Db,
        private readonly feeds: FeedConfig[] = [],
        private readonly keywords = KEYWORDS,
    ) {}

    addFeed(feed: FeedConfig) {
        this.feeds.push(feed);
        return this;
    }

    async run() {
        if (this.isRunning) return { inserted: 0 };
        this.isRunning = true;

        try {
            const matched: Array<{
                sourceName: string;
                originalTitle: string;
                sourceUrl: string;
                articleExcerpt: string | null;
                articleBody: string | null;
                matchedKeywords: string[];
            }> = [];

            for (const feed of this.feeds) {
                try {
                    const raw = await this.fetchFeed(feed.url);
                    const items = this.parse(raw, feed);

                    for (const item of items) {
                        const lower = item.title.toLowerCase();
                        const hits = this.keywords.filter((kw) =>
                            lower.includes(kw),
                        );

                        if (hits.length > 0) {
                            matched.push({
                                sourceName: feed.name,
                                originalTitle: item.title,
                                sourceUrl: item.url,
                                articleExcerpt: item.excerpt ?? null,
                                articleBody: null,
                                matchedKeywords: hits,
                            });
                        }
                    }
                } catch (err) {
                    console.error(
                        `[scraper] scraping ${feed.name} failed:`,
                        err,
                    );
                }
            }

            if (matched.length === 0) return { inserted: 0 };

            let cursor = 0;
            const worker = async () => {
                while (cursor < matched.length) {
                    const item = matched[cursor++];
                    try {
                        if (this.isTimeMkCluster(item.sourceUrl)) {
                            const portal = await this.resolvePortal(
                                item.sourceUrl,
                            );
                            if (portal) {
                                item.sourceName = portal.sourceName;
                                item.sourceUrl = portal.sourceUrl;
                            }
                        }
                        if (!this.isTimeMkCluster(item.sourceUrl)) {
                            item.articleBody = await this.fetchArticleBody(
                                item.sourceUrl,
                            );
                        }
                    } catch (err) {
                        console.warn(
                            `[scraper] enrichment failed for ${item.sourceUrl}:`,
                            err,
                        );
                    }
                }
            };
            await Promise.all(
                Array.from({ length: Math.min(3, matched.length) }, worker),
            );

            const inserted = await this.db
                .insert(stagedArticles)
                .values(matched)
                .onConflictDoNothing({ target: stagedArticles.sourceUrl })
                .returning({ id: stagedArticles.id });

            console.log(
                `[scraper] inserted ${inserted.length} new articles out of ${matched.length} matched`,
            );

            return { inserted: inserted.length };
        } finally {
            this.isRunning = false;
        }
    }

    private async fetchFeed(url: string): Promise<string> {
        const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
    }

    private parse(
        raw: string,
        feed: FeedConfig,
    ): Array<{ title: string; url: string; excerpt?: string }> {
        if (feed.type === "json" && feed.jsonMap) {
            return feed.jsonMap(JSON.parse(raw));
        }

        const blocks = raw.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
        return blocks.flatMap((block) => {
            const title = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
            const link =
                block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ??
                block.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1];
            const description = block.match(
                /<description[^>]*>([\s\S]*?)<\/description>/i,
            )?.[1];

            if (!title || !link) return [];

            return [
                {
                    title: this.cleanXml(title),
                    url: this.cleanXml(link),
                    excerpt: description
                        ? this.cleanXml(description).slice(0, 400)
                        : undefined,
                },
            ];
        });
    }

    private cleanXml(str: string): string {
        return str
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/<[^>]*>/g, " ")
            .replace(/&nbsp;/g, " ")
            .replace(/&quot;/g, '"')
            .replace(/&#039;|&apos;/g, "'")
            .replace(/&amp;/g, "&")
            .replace(/\s+/g, " ")
            .replace(/\s+\|\s+[^|]+$/, "")
            .trim();
    }

    private isTimeMkCluster(url: string): boolean {
        return /^https?:\/\/([^/]+\.)?time\.mk\/c\//i.test(url);
    }

    private async resolvePortal(
        clusterUrl: string,
    ): Promise<{ sourceName: string; sourceUrl: string } | null> {
        try {
            const res = await fetch(clusterUrl, {
                signal: AbortSignal.timeout(8_000),
            });
            if (!res.ok) return null;
            const html = await res.text();

            const hash = html.match(
                /href=["'](?:[^"']*\/)?r\/c\/([0-9a-f]+)\/?["']/i,
            )?.[1];
            if (!hash) return null;

            const hop = await fetch(`https://time.mk/r/c/${hash}/`, {
                redirect: "manual",
                signal: AbortSignal.timeout(8_000),
                headers: { referer: "https://time.mk/", accept: "text/html" },
            });
            if (hop.status < 300 || hop.status >= 400) return null;
            const location = hop.headers.get("location");
            return location ? this.portalFromHref(location) : null;
        } catch (err) {
            console.warn(
                `[scraper] portal resolution failed for ${clusterUrl}:`,
                err,
            );
            return null;
        }
    }

    private portalFromHref(
        href: string,
    ): { sourceName: string; sourceUrl: string } | null {
        let candidate: URL;
        try {
            candidate = new URL(href, "https://time.mk/");
        } catch {
            return null;
        }
        if (candidate.protocol !== "http:" && candidate.protocol !== "https:") {
            return null;
        }
        const host = candidate.hostname.toLowerCase();
        if (host === "time.mk" || host.endsWith(".time.mk")) return null;
        if (SOCIAL_HOSTS.some((s) => host === s || host.endsWith(`.${s}`))) {
            return null;
        }
        if (
            /\.(jpe?g|png|gif|webp|svg|css|js|ico|mp4)(\?|$)/i.test(
                candidate.pathname,
            )
        ) {
            return null;
        }

        const name = host.replace(/^www\./, "");
        return {
            sourceName: name.charAt(0).toUpperCase() + name.slice(1),
            sourceUrl: candidate.href,
        };
    }

    private async fetchArticleBody(url: string): Promise<string | null> {
        try {
            const res = await fetch(url, {
                signal: AbortSignal.timeout(8_000),
            });
            if (!res.ok) return null;
            if (!res.headers.get("content-type")?.includes("text/html")) {
                return null;
            }
            const html = await res.text();
            const text = this.cleanXml(
                html.replace(
                    /<(script|style|noscript|nav|footer|header)[\s>][\s\S]*?<\/\1\s*>/gi,
                    " ",
                ),
            );
            if (text.length < MIN_BODY_LENGTH) return null;
            return text.slice(0, 3500);
        } catch {
            return null;
        }
    }
}
