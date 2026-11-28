import {
    integer,
    jsonb,
    pgTable,
    serial,
    text,
    timestamp,
    uniqueIndex,
} from "drizzle-orm/pg-core";
import type { HeadlineBlankItem } from "./articles";
import { user } from "./auth";
import type { BlankProgressState, UsedLifelines } from "./gameplay";

export type ContestRoundItem = {
    index: number;
    originalTitle: string;
    templateTitle: string;
    sourceName: string;
    sourceUrl: string;
    eventContext?: string | null;
    blanks: HeadlineBlankItem[];
};

export type ContestRoundProgress = {
    progress: Record<string, BlankProgressState>;
    usedLifelines: UsedLifelines;
    solved: boolean;
    score: number;
};

export const weeklyContests = pgTable("weekly_contests", {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    durationSeconds: integer("duration_seconds").default(600).notNull(),
    rounds: jsonb("rounds").$type<ContestRoundItem[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
        .defaultNow()
        .notNull(),
});

export const contestEntries = pgTable(
    "contest_entries",
    {
        id: serial("id").primaryKey(),
        contestId: integer("contest_id")
            .notNull()
            .references(() => weeklyContests.id, { onDelete: "cascade" }),
        userId: text("user_id")
            .notNull()
            .references(() => user.id, { onDelete: "cascade" }),
        startedAt: timestamp("started_at", { withTimezone: true })
            .defaultNow()
            .notNull(),
        finishedAt: timestamp("finished_at", { withTimezone: true }),
        score: integer("score").default(0).notNull(),
        wrongGuessesCount: integer("wrong_guesses_count").default(0).notNull(),
        penaltySeconds: integer("penalty_seconds").default(0).notNull(),
        roundsProgress: jsonb("rounds_progress")
            .$type<ContestRoundProgress[]>()
            .default([])
            .notNull(),
    },
    (table) => [
        uniqueIndex("contest_entry_unique_idx").on(
            table.contestId,
            table.userId,
        ),
    ],
);

export type WeeklyContestItem = typeof weeklyContests.$inferSelect;
export type WeeklyContestInsert = typeof weeklyContests.$inferInsert;
export type ContestEntryItem = typeof contestEntries.$inferSelect;
export type ContestEntryInsert = typeof contestEntries.$inferInsert;
