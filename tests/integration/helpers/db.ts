import "../../../src/server/load";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, describe } from "vitest";
import type { Db } from "../../../src/database/drizzle/db";
import * as schemaRelations from "../../../src/database/drizzle/relations";
import * as schemaTables from "../../../src/database/drizzle/schema";
import { user } from "../../../src/database/drizzle/schema/auth";

// Reads only TEST_DATABASE_URL, from the environment or `.env` (the shared
// server loader fills the gaps); the app's main database connection is never
// used. When the variable is absent the whole file is reported as skipped.
const url = process.env.TEST_DATABASE_URL;

export const describeDb = url ? describe : describe.skip;

const fullSchema = { ...schemaTables, ...schemaRelations };

let db: Db | undefined;
let client: ReturnType<typeof postgres> | undefined;

export function testDb(): Db {
    client ??= postgres(url as string, { max: 1 });
    db ??= drizzle(client, { schema: fullSchema });
    return db;
}

afterAll(async () => {
    await client?.end();
});

export async function migrateTestDb() {
    const client = postgres(url as string, { max: 1 });
    await migrate(drizzle(client), {
        migrationsFolder: "./src/database/migrations",
    });
    await client.end();
}

export async function truncateAll() {
    await testDb().execute(
        sql.raw(
            'TRUNCATE TABLE contest_entries, weekly_contests, game_sessions, time_machine_logs, user_badges, daily_challenges, staged_articles, "user" CASCADE',
        ),
    );
}

export async function createUser(
    overrides: Partial<typeof user.$inferInsert> = {},
) {
    const id = overrides.id ?? crypto.randomUUID();
    const [row] = await testDb()
        .insert(user)
        .values({
            id,
            name: "Тест корисник",
            email: `${id}@test.local`,
            emailVerified: false,
            role: "player",
            totalPoints: 0,
            currentStreak: 0,
            longestStreak: 0,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...overrides,
        })
        .returning();
    return row;
}
