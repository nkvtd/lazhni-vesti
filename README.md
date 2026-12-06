<div align="center">
  <br />
  <img src="public/assets/lv_logo.svg" alt="Лажни вести? logo" width="360" />
  <br /><br />

  <p align="center">
    <strong>Daily satirical Macedonian headline-guessing web game</strong>
  </p>

  <p align="center">
    Inspired by Wordle and built around real, bizarre, and seemingly unbelievable headlines from Macedonian news portals — featuring daily challenges, a weekly speed contest, a 12-month archive heatmap, streaks, badges, career ranks, leaderboards, and a Time Machine recovery mechanic.
  </p>

  <p align="center">
    <a href="#overview">Overview</a> •
    <a href="#key-features">Features</a> •
    <a href="#tech-stack">Tech Stack</a> •
    <a href="#architecture--pipeline">Architecture</a> •
    <a href="#gameplay--gamification">Gameplay</a> •
    <a href="#editorial-pipeline--admin-panel">Editorial Pipeline</a> •
    <a href="#development-setup">Development</a> •
    <a href="#production-deployment">Production</a>
  </p>

  <p align="center">
    <a href="https://github.com/nkvtd/lazhni-vesti/actions/workflows/lint.yml"><img src="https://img.shields.io/github/actions/workflow/status/nkvtd/lazhni-vesti/lint.yml?style=flat-square&logo=github&label=lint" alt="Lint Status" /></a>
    <a href="https://github.com/nkvtd/lazhni-vesti/actions/workflows/docker.yml"><img src="https://img.shields.io/github/actions/workflow/status/nkvtd/lazhni-vesti/docker.yml?style=flat-square&logo=docker&logoColor=white&label=docker" alt="Docker Build" /></a>
    <img src="https://img.shields.io/badge/vike-SSR-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vike SSR" />
    <img src="https://img.shields.io/badge/vue-3-4FC08D?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3" />
    <img src="https://img.shields.io/badge/hono-server-E36002?style=flat-square&logo=hono&logoColor=white" alt="Hono" />
    <img src="https://img.shields.io/badge/postgresql-18-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 18" />
    <img src="https://img.shields.io/badge/drizzle-ORM-C5F74F?style=flat-square&logo=drizzle&logoColor=black" alt="Drizzle ORM" />
  </p>
</div>

---

## Table of Contents

- [Table of Contents](#table-of-contents)
- [Overview](#overview)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Architecture \& Pipeline](#architecture--pipeline)
- [Gameplay \& Gamification](#gameplay--gamification)
  - [Scoring \& Two-Phase Loop](#scoring--two-phase-loop)
  - [Weekly Contest](#weekly-contest)
  - [Guest Play \& Account Sync](#guest-play--account-sync)
  - [Archive, Heatmap \& Time Machine](#archive-heatmap--time-machine)
  - [Badges, Ranks \& Leaderboards](#badges-ranks--leaderboards)
- [Editorial Pipeline \& Admin Panel](#editorial-pipeline--admin-panel)
- [Routes \& RPC Surface](#routes--rpc-surface)
  - [Pages (Vike SSR)](#pages-vike-ssr)
  - [Telefunc RPCs (`/_telefunc`)](#telefunc-rpcs-_telefunc)
- [Development Setup](#development-setup)
  - [Prerequisites](#prerequisites)
  - [1. Clone \& Install](#1-clone--install)
  - [2. Configure Environment Variables](#2-configure-environment-variables)
  - [3. Start PostgreSQL \& Run Migrations](#3-start-postgresql--run-migrations)
  - [4. Run in Development Mode](#4-run-in-development-mode)
  - [Testing](#testing)
  - [Available Scripts](#available-scripts)
- [Production Deployment](#production-deployment)
- [Project Structure](#project-structure)

---

## Overview

**„Лажни вести?“** (`lazhni-vesti`) turns absurd, real Macedonian news headlines into a daily word-guessing game. Every day at midnight (`Europe/Skopje`), a new curated headline goes live with 2–3 key single words hidden behind inline blanks (`{{0}}`, `{{1}}`, etc.). The daily round is a two-phase loop: first players decipher the missing words inside inline Wordle tiles (Phase 1, starting at 850 points), then — after a win — logged-in players pick the factually accurate summary out of four neutral options to unlock a media-literacy mini-lesson (Phase 2, +150 bonus, 1000 points per day).

Under the hood, the application is a full-stack TypeScript SSR app built on **Vike**, **Vue 3**, **Hono**, **Telefunc**, **Better Auth**, and **Drizzle ORM** backed by **PostgreSQL 18**. An automated RSS scraper pulls candidate headlines plus their article bodies into a moderation queue, where editors can use an integrated LLM assistant to draft blanks, length-matched decoys, a spoiler-free event context, and the four-summary reality check before scheduling immutable daily challenges and weekly contests.

---

## Key Features

- **Two-Phase Daily Loop (`Europe/Skopje`):** Phase 1 (`/play`) starts at **850** points; Phase 2 (`/debrief`) adds a **+150** media-literacy check for winner accounts, for a daily maximum of **1000**. Server-side masking keeps unrevealed words, hints, and source URLs off the client.
- **Inline Wordle Gameplay with Lifelines:** Missing words are typed directly into inline letter tiles with exact / misplaced / absent feedback. Players get a free satirical hint, a free `„Што се случи?“` context panel, a `Откриј буква` lifeline (**-40**), and a `4 опции` lifeline (**-80**, wrong pick **-30**). After three wrong attempts on a blank, the options unlock automatically at no cost (server-verified).
- **Instant Guest Play with Verified Sync:** Unregistered players can start immediately with progress saved in `localStorage`. Signing up or logging in on the same day automatically migrates and server-verifies their session into PostgreSQL — on any route.
- **Weekly Speed Contest (`/contest`):** A logged-in contest over 2–5 headlines under a server-enforced time limit (default 600s), with +15s penalty per wrong guess and standings ordered by score, then time plus penalty.
- **12-Month Archive & Activity Heatmap:** A 52-week GitHub/LeetCode-style activity grid (today included) and a chronological archive list (today excluded) for replaying up to a year of past headlines in Free Play or Time Machine mode.
- **Time Machine Recovery:** Players can spend `1,500` accumulated points (up to `2` times per Skopje calendar month) to replay a missed archive date and repair a broken streak or earn credit toward a monthly badge.
- **Streaks, Badges & Career Ranks:** Automatic streak badges at `7`, `30`, and `100` days, monthly `"Месечен Шампион (YYYY-MM)"` badges for `15+` wins, plus v2 badges (`Факт-чекер`, `Без помош`, `Неделен херој`, `Шампион на неделата`). Career ranks are derived live from `totalPoints`.
- **Three-Tab Leaderboard:** Daily (`Денес`), weekly (`Оваа недела`), and all-time (`Севкупно`) top-50 rankings with badge icons and career-rank chips.
- **Automated RSS Aggregator & AI-Assisted Admin Panel:** A 6-hour background scraper resolves aggregator links to their original source portals, extracts article bodies, and stages keyword-matched articles. The admin dashboard supports full CRUD, search, LLM proposals (blanks + length-matched decoys + four-summary reality check), transactional publishing, and a weekly contest builder.
- **Concurrency-Safe Backend:** Registered gameplay, lifelines, Phase 2, guest sync, and contest moves are serialized inside PostgreSQL transactions with row-level `FOR UPDATE` locking; future-date access is blocked at both route and RPC layers, and database unique constraints enforce idempotency.

---

## Tech Stack

| Category | Technology | Role in `lazhni-vesti` |
| :--- | :--- | :--- |
| **SSR & Routing** | Vike, `vike-vue` | Filesystem routing, SSR `+data.ts` loaders, `+guard.ts` access guards, and hydration. |
| **Frontend UI** | Vue 3 (Composition API), Tailwind CSS v4 | Reactive game board, inline Wordle tiles, archive heatmap, modals, and newsprint/brutalist design tokens (`Bitter` + `Inter`). |
| **HTTP Server** | Hono, `@vikejs/hono`, `@universal-middleware/core` | Request pipeline for DI middleware, Better Auth session resolution, Telefunc RPCs, and Vike SSR. |
| **RPC Layer** | Telefunc | Type-safe client-to-server mutations (`/_telefunc`) with `Abort` error bubbling. |
| **Database & ORM** | PostgreSQL 18, Drizzle ORM, `postgres.js` | Relational storage (`timestamptz`), HMR-safe singleton pool, transactional locks, and SQL migrations. |
| **Authentication** | Better Auth (Drizzle PG Adapter) | Email/password, custom player fields (`role`, `totalPoints`, streaks), and auto-generated handles. |
| **AI / LLM** | OpenAI SDK (`openai`) | Connects to OpenAI-compatible inference (`gpt-6-luna`, `30s` timeout) grounded on the article body to propose single-word blanks, length-matched decoys, event context, a technique tag, and the four-summary reality check. |
| **Code Quality** | Biome, TypeScript | Unified linting, formatting, and strict static type checking. |
| **Testing** | Vitest, `@vitest/coverage-v8` | Two isolated projects — fast unit tests and database-backed integration tests — with v8 coverage. |
| **Deployment** | Docker, GitHub Actions, GHCR | Multi-stage production builds pushed to `ghcr.io/nkvtd/lazhni-vesti:latest` and orchestrated via Docker Compose. |

---

## Architecture & Pipeline

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                      Editorial & Content Pipeline                         │
│          RSS / JSON Feeds  ──►  ScraperService (6h cron + 10s timeout)    │
│              Resolve source portal URLs ──► extract article text          │
│                                        │                                  │
│                                        ▼                                  │
│                    staged_articles (DB, excerpt + articleBody)            │
│                                        │                                  │
│  Admin Panel (/admin) + LlmService (gpt-6-luna, 30s timeout)              │
│    blanks + length-matched decoys + eventContext + realityCheck (4)       │
│                                        │  Transactional Publish           │
│                                        ▼                                  │
│                    daily_challenges (Immutable)  +  weekly_contests       │
└───────────────────────────────────────────────────────────────────────────┘
                                         │
                                         ▼
┌───────────────────────────────────────────────────────────────────────────┐
│  Hono + Vike Server Pipeline (src/server/hono.ts)                         │
│  1. servicesMiddleware          -> injects { db, llm, scraper, ... }      │
│  2. betterAuthSessionMiddleware -> resolves cookie to { user: AppUser }   │
│  3. betterAuthHandler           -> /api/auth/**                           │
│  4. telefuncHandler             -> /_telefunc RPC mutations               │
│  5. Vike SSR                    -> +guard.ts -> +data.ts -> +Page.vue     │
└───────────────────────────────────────────────────────────────────────────┘
                                         │
                                         ▼
┌───────────────────────────────────────────────────────────────────────────┐
│  PostgreSQL 18 + Drizzle ORM                                              │
│  • Auth:         user, session, account, verification                     │
│  • Content:      staged_articles, daily_challenges                        │
│  • Contests:     weekly_contests, contest_entries                         │
│  • Gameplay:     game_sessions (unique user_id + challenge_id)            │
│  • Gamification: badges (unique name), user_badges, time_machine_logs     │
└───────────────────────────────────────────────────────────────────────────┘
```

---

## Gameplay & Gamification

### Scoring & Two-Phase Loop
- Each hidden slot (`{{0}}`, `{{1}}`, …) represents **one independent word** (never a multi-word phrase). `normalizeSingleWord()` trims, lowercases, strips punctuation, and rejects internal whitespace.
- **Phase 1 (`/play`) starts at `850` points** (`PHASE1_MAX_SCORE`):
  - **The round's first wrong guess is free (`0`);** every subsequent miss (on any blank) costs **`-30`** (`WRONG_PENALTY`).
  - **`Откриј буква` (`-40`):** reveals the first unrevealed character of the active blank.
  - **`4 опции` (`-80`):** shows the answer plus 3 decoys. A wrong option pick costs `-30`, is stored in `eliminatedOptions`, and is struck out and disabled.
  - **Free auto-assist:** after `3` wrong attempts on the same blank, `4 опции` unlocks automatically at `0` cost (server-verified in `usedLifelines.freeAssists`).
  - **Free satirical hint** (`HINT_PENALTY = 0`) and an optional spoiler-free `„Што се случи?“` event context. When a blank's options are active, its input becomes `readonly` (still clickable to switch blanks) and the UI asks the player to choose an option instead of typing.
  - **Inline Wordle feedback:** each wrong guess paints the tiles `exact` (teal), `misplaced` (amber), or `absent` (muted).
  - **Floor:** `0` points. Solving all blanks with `score > 0` wins; hitting `0` ends the round as a loss.
- **Phase 2 (`/debrief` and `/debrief/@date`):** logged-in only, requires a won, non-free-play round. The player picks the factual summary from **4 neutral summaries** (Variant B); a correct pick adds **`+150`** (`PHASE2_BONUS`) to the session score and to `user.totalPoints` (daily max **`1000`**), then reveals the correct index, the media-literacy technique lesson (7-technique catalog), the source link, and community stats. A correct answer awards **`Факт-чекер`**.

### Weekly Contest
- `/contest` is a logged-in weekly speed contest over **2–5 headlines**. Each round starts at `850` points and uses the same lifelines.
- The server enforces `durationSeconds` (default `600`) capped at the contest's `endsAt`; the client anchors its countdown to `serverNowIso` and reloads once on expiry.
- Wrong guesses add **`+15s`** each. Standings order by `score DESC`, then `elapsed + penaltySeconds ASC`.
- When the contest ends, #1 (with `score > 0`) receives **`Шампион на неделата`**.

### Guest Play & Account Sync
- Guests play statelessly by sending their client `anonState` to `onSubmitGuess`, `onRevealLetter`, and `onUnlockOptions`, and persist progress in `localStorage` (`lv_anon_YYYY-MM-DD`, including revealed letter chars, eliminated options, free assists, and Phase 2 state).
- Global sync lives in `+Layout.vue`: on any route, when a logged-in user has a `lv_anon_<today>` key, it calls `onSyncAnonymousSession`, re-verifies every solved word, revealed letter, paid option, auto-assist, and eliminated decoy on the server inside a transaction, clears the key, and reloads. Corrupted JSON is cleared; network errors keep the key for retry.
- New accounts without a custom display name receive a generated Macedonian handle (e.g. `Sumliv-Machor-42`, `Brza-Mechka-99`) via `UsernameGeneratorService`, editable anytime on `/account` (`3–30` characters).

### Archive, Heatmap & Time Machine
- `/archive` displays a 52-week `ActivityHeatmap` and a chronological list of past challenges. The loader fetches up to `371` rows with `lte(playDate, today)`, so **today is included on the heatmap**; the list itself filters to `playDate < today`.
- `/archive/@date` redirects today's date to `/play`, returns `404` for future or invalid dates, and loads the selected past challenge.
- **Time Machine Eligibility:** An unplayed past date is eligible for recovery when the player has `totalPoints >= 1500`, fewer than `2` uses in the current Skopje calendar month, and winning that date either **extends their active streak** or **falls within the current calendar month**.
- Winning an eligible Time Machine round deducts `1,500` points, awards the round's score, logs the usage in `time_machine_logs`, and recalculates streaks and badges. Losing incurs no Time Machine charge. Ineligible archive dates remain playable in **Free Play** mode without affecting global stats.

### Badges, Ranks & Leaderboards
- **Streak Badges:** `7 дена по ред` (`fire`), `30 дена по ред` (`trophy`), `100 дена по ред` (`crown`).
- **Monthly Badges:** `Месечен Шампион (YYYY-MM)` (`calendar`) upon reaching **15+** non-free-play wins in a calendar month.
- **V2 Badges:** `Факт-чекер` (`check`), `Без помош` (`shield`, win with no lifelines or auto-assists), `Неделен херој` (`medal`, 5+ wins in the current Skopje week), `Шампион на неделата` (`crown`, weekly contest winner).
- **Career Ranks (`src/utils/ranks.ts`):** derived live from `user.totalPoints` — *Приправник* `0` → *Теренски репортер* `1000` → *Дежурен уредник* `3000` → *Главен уредник* `7000` → *Медиумски магнат* `15000`. Not stored in the database.
- **Leaderboards (`/leaderboard`):** three tabs — `Денес` (today's non-free-play top `50`, `score DESC, completedAt ASC`), `Оваа недела` (weekly points and win count), and `Севкупно` (`totalPoints DESC, longestStreak DESC` with career-rank chips) — all with earned badge icons.

---

## Editorial Pipeline & Admin Panel

1. **Automated Scraping (`ScraperService`):** Runs every `6` hours in production (and on demand via **"Повлечи вести"** in `/admin`). Polls configured Macedonian news RSS/JSON feeds with a `10s` timeout, cleans XML/CDATA and trailing suffixes, matches against curated Macedonian keywords, resolves aggregator redirect links to their original source portals, and enriches matched items with concurrency `3`: extracts `articleBody` (`≥ 250` chars, up to `3500`, skipping social hosts and static assets) and keeps `articleExcerpt` from `<description>`. Batch-inserts into `staged_articles` (`onConflictDoNothing` on `source_url`).
2. **Staged Queue & AI Assist (`/admin`):** Role-guarded (`role === "admin"`). Editors can search pending articles (`originalTitle`, `sourceName`, `matchedKeywords`), manually add or edit articles, delete with two-step confirmation, or click **"Генерирај AI шаблон"** to have `LlmService` select 2–3 single words and write satirical hints. The LLM is grounded on `articleBody` (falling back to `articleExcerpt`), must return 3 unique decoys with **exactly the answer's letter count** (prompt + filter + one corrective retry), a leak-checked `eventContext`, a validated `techniqueId`, and four neutral `realityCheck.summaries` with `correctIndex 0..3`.
3. **Immutable Publishing:** Clicking **"Објави предизвик"** validates the date, single-word blanks, the four-summary reality check, and — in the editor — that every decoy is a single word with the same trimmed length as its answer, then runs a transaction marking the staged row `"approved"` and inserting into `daily_challenges`. Published challenges are listed under the read-only upcoming schedule and cannot be overwritten.
4. **Weekly Contest Builder:** The same admin panel creates `weekly_contests` from **2–5** staged articles with valid proposals; timestamps are converted to ISO on the client before submission.

---

## Routes & RPC Surface

### Pages (Vike SSR)

| Route | Guard | Description |
| :--- | :--- | :--- |
| `/` | Public | Landing page: date, masked teaser, `„Играј го денешниот предизвик“` CTA, streak/points chips, completed state with a live countdown to Skopje midnight, and a Phase 2 CTA. |
| `/play` | Public | Daily Phase 1 game with inline Wordle tiles, hints, lifelines, and the score rail. |
| `/debrief` | Authenticated + won + non-free-play | Phase 2 reality check for today, with the media-literacy mini-lesson and community stats. |
| `/debrief/@date` | Authenticated + won + non-free-play (`YYYY-MM-DD`, past only) | Phase 2 for a past archive date (`today` redirects to `/debrief`; future dates return `404`). |
| `/contest` | Public (playing requires auth) | Weekly speed-decoding contest and standings. |
| `/archive` | Public | 52-week Activity Heatmap (today included) and the chronological list of past challenges (today excluded). |
| `/archive/@date` | Public (`YYYY-MM-DD`, past only) | Play a past challenge in Time Machine or Free Play mode (`today` redirects to `/play`; future dates return `404`). |
| `/leaderboard` | Public | Three-tab leaderboard: `Денес`, `Оваа недела`, `Севкупно`. |
| `/account` | Authenticated | Career rank, name edit, password change, badges, Time Machine quota, `„Моето знаење“` learned techniques, and the `„Оваа недела“` strip. |
| `/admin` | `role === "admin"` | Staged article queue, manual/RSS ingestion, AI proposals, challenge publisher, upcoming schedule, and the weekly contest builder. |
| `/login` | Public | Email/password sign-in via Better Auth; authenticated users are redirected to `/account`; supports `?redirect=`. |
| `/signup` | Public | Registration with automatic Macedonian handle generation; authenticated users are redirected to `/account`; supports `?redirect=`. |
| `_error` | — | Error boundary page (403, 404, 500). |

### Telefunc RPCs (`/_telefunc`)

| Module | Functions | Access |
| :--- | :--- | :--- |
| `src/pages/index/Game.telefunc.ts` | `onSubmitGuess`, `onRevealLetter`, `onUnlockOptions`, `onSubmitRealityCheck`, `onGetCommunityStats`, `onSyncAnonymousSession` | Public (Phase 2 and guest sync require auth) |
| `src/pages/contest/Contest.telefunc.ts` | `onStartContest`, `onContestGuess`, `onContestRevealLetter`, `onContestUnlockOptions` | Authenticated |
| ↳ | `onGetContestStandings` | Public |
| `src/pages/account/Account.telefunc.ts` | `onUpdateUsername` | Authenticated |
| `src/pages/admin/Admin.telefunc.ts` | `onTriggerScrape`, `onSearchStagedArticles`, `onCreateStagedArticle`, `onUpdateStagedArticle`, `onDeleteStagedArticle`, `onGenerateAiProposal`, `onPublishChallenge`, `onCreateWeeklyContest` | Admin (`role === "admin"`) |

---

## Development Setup

### Prerequisites
- **Node.js** `>= 22.12` (required by Vitest 5; `24` also works)
- **PostgreSQL 18** (or Docker + Docker Compose)

### 1. Clone & Install

```bash
git clone https://github.com/nkvtd/lazhni-vesti.git
cd lazhni-vesti
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

```ini
# --- Shared (Dev & Prod) ---
PORT=3000
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=lv-db
POSTGRES_PORT=5432

BETTER_AUTH_SECRET=dev-secret-please-change-me-in-production
OPENAI_API_KEY=

# Optional OAuth
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=

# --- Local Development (`docker compose up -d postgres` + `npm run dev`) ---
NODE_ENV=development
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/lv-db
BETTER_AUTH_URL=http://localhost:3000
# Optional, only for the integration tests
TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/lv-test

# --- Production Overrides (`docker compose up -d`) ---
# NODE_ENV=production
# BETTER_AUTH_URL=https://lv.nkvtd.com
```

### 3. Start PostgreSQL & Run Migrations

```bash
# Start PostgreSQL 18 via Docker Compose
docker compose up -d postgres

# Apply Drizzle SQL migrations
npm run drizzle:migrate
```

### 4. Run in Development Mode

```bash
npm run dev
```

To access `/admin`, register an account, open Drizzle Studio (`npm run drizzle:studio`), and set your user's `role` column to `admin`.

### Testing

The suite runs as two Vitest projects: `unit` covers the pure helpers and query functions with no database (about a second), and `integration` exercises the real Drizzle queries against PostgreSQL plus the Vike `+guard.ts` / `+data.ts` loaders with typed mock page contexts.

```bash
npm test                 # unit project
npm run test:watch       # unit project, watch mode
npm run test:integration # integration project (sequential)
npm run test:coverage    # unit project with a v8 coverage report
```

Integration tests:
- Read `TEST_DATABASE_URL` only — never `DATABASE_URL` — from the shell or `.env`; when it is absent, the database files are reported as skipped.
- Need an empty, disposable database: `docker exec lv-postgres createdb -U postgres lv-test`, then set `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/lv-test` in `.env`.
- Truncate eight tables before every test (`contest_entries`, `weekly_contests`, `game_sessions`, `time_machine_logs`, `user_badges`, `daily_challenges`, `staged_articles`, `user`) and apply the migrations once per file — never point them at the development database.

Coverage is written to `coverage/` (git-ignored); open `coverage/index.html`.

### Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start the Vike + Hono development server with HMR. |
| `npm run build` | Build the production Vike bundle. |
| `npm run preview` | Build and preview the production app locally. |
| `npm test` | Run the unit test project. |
| `npm run test:watch` | Run the unit test project in watch mode. |
| `npm run test:integration` | Run the database-backed integration project (sequential). |
| `npm run test:coverage` | Run the unit tests with a v8 coverage report in `coverage/`. |
| `npx tsc --noEmit` | Run strict TypeScript type checking across the project. |
| `npm run lint` | Run Biome lint and formatting checks on `src/`, `tests/`, and `vitest.config.ts`. |
| `npm run lint:fix` | Auto-fix Biome lint issues in `src/`, `tests/`, and `vitest.config.ts`. |
| `npm run format` | Format the repository with Biome (4-space indentation). |
| `npm run drizzle:generate` | Generate SQL migrations from `src/database/drizzle/schema/`. |
| `npm run drizzle:migrate` | Apply pending SQL migrations to PostgreSQL. |
| `npm run drizzle:studio` | Launch Drizzle Studio to inspect and edit database rows. |
| `npm run prod` | Pull latest GHCR image and start/update the production stack (`docker compose pull && docker compose up -d`). |

---

## Production Deployment

Pushing to `main` triggers `.github/workflows/lint.yml` and `.github/workflows/docker.yml`, building the multi-stage `Dockerfile` (with `tzdata` and `TZ=Europe/Skopje`) and publishing `ghcr.io/nkvtd/lazhni-vesti:latest`.

On the production host:

```bash
# Ensure .env is configured for production, then pull and start
npm run prod
```

On container startup, `lv-app` waits for `lv-postgres` to become healthy, automatically runs `npm run drizzle:migrate`, initializes the singleton services and 6-hour RSS scraper via `+server.ts`, and serves the Hono + Vike app on port `3000`.

---

## Project Structure

```text
lazhni-vesti/
├── public/
│   └── assets/
│       └── lv_logo.svg                         # Project logo
├── src/
│   ├── components/
│   │   ├── admin/                    # ChallengeEditorModal, StagedArticleRow
│   │   ├── archive/                  # ActivityHeatmap (52-week grid)
│   │   ├── game/                     # AnonSyncBanner, BehindTheHeadline, GamePlay, GameSummaryModal, HeadlineBoard, ScoreHud, WordBlankSlot
│   │   ├── layout/                   # AppLoader (boot splash), Navbar, Footer
│   │   └── ui/                       # BadgeIcon
│   ├── composables/
│   │   └── useGameSession.ts         # Reactive Phase 1 state (hybrid DB + localStorage)
│   ├── database/
│   │   ├── migrations/               # Drizzle Kit SQL migrations
│   │   └── drizzle/
│   │       ├── db.ts                 # HMR-safe singleton pool + Db, Tx, DbOrTx types
│   │       ├── relations.ts          # Drizzle relational definitions
│   │       ├── schema/               # auth, articles, contests, gameplay, gamification tables
│   │       └── queries/              # challenges, contests, gameplay, gamification, leaderboard, staging, util
│   ├── pages/                        # index, play, debrief, contest, archive, leaderboard, account, admin, login, signup, _error
│   ├── server/
│   │   ├── services/                 # ScraperService, LlmService, UsernameGeneratorService, singleton container
│   │   ├── load.ts                   # Native .env loader
│   │   ├── env.ts                    # Environment dictionary export
│   │   ├── better-auth.ts            # Better Auth config & username hook
│   │   ├── better-auth-handler.ts    # Session middleware & /api/auth/** handler
│   │   ├── hono.ts                   # Hono middleware & Vike integration
│   │   ├── services-middleware.ts    # Injects singletons into request context
│   │   └── telefunc-handler.ts       # /_telefunc RPC handler
│   └── utils/                        # error.ts, format.ts, mediaLiteracy.ts, ranks.ts, score.ts
├── tests/
│   ├── unit/                         # Pure helper and query-function tests (no database)
│   └── integration/                  # Real-Postgres query tests, Vike route tests, shared db helper
├── +server.ts                        # Vike server entry & production startup hook
├── Dockerfile                        # Multi-stage production container build
├── docker-compose.yml                # lv-app + lv-postgres orchestration
├── biome.json                        # Biome configuration
├── drizzle.config.ts                 # Drizzle Kit configuration
├── global.d.ts                       # Vike, Universal & Telefunc context types
├── vite.config.ts                    # Vite plugins (Vike, Vue, Tailwind v4, Telefunc)
└── vitest.config.ts                  # Vitest projects (unit, integration) + v8 coverage
```
