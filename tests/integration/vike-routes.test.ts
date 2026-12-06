import type { PageContextServer } from "vike/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getChallengeForClient } from "../../src/database/drizzle/queries/challenges";
import { guard as accountGuard } from "../../src/pages/account/+guard";
import { guard as adminGuard } from "../../src/pages/admin/+guard";
import { data as archiveData } from "../../src/pages/archive/@date/+data";
import { data as debriefData } from "../../src/pages/debrief/+data";

vi.mock("../../src/database/drizzle/queries/challenges", () => ({
    getChallengeForClient: vi.fn(),
}));

type Challenge = Awaited<ReturnType<typeof getChallengeForClient>>;

const redirectTo = (url: string) =>
    expect.objectContaining({
        _pageContextAbort: expect.objectContaining({
            _urlRedirect: expect.objectContaining({ url }),
        }),
    });

const statusCode = (code: number) =>
    expect.objectContaining({
        _pageContextAbort: expect.objectContaining({ abortStatusCode: code }),
    });

function ctx(options: { user?: unknown; date?: string } = {}) {
    return {
        user: options.user ?? null,
        routeParams: { date: options.date ?? "2026-01-05" },
        db: {},
    } as unknown as PageContextServer;
}

function challengeFixture(won: boolean, isFreePlay: boolean) {
    return {
        id: 1,
        playDate: "2026-03-09",
        won,
        isFreePlay,
    } as unknown as Challenge;
}

describe("vike route guards and data", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-03-10T12:00:00Z"));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.mocked(getChallengeForClient).mockReset();
    });

    it("redirects guests away from /account", () => {
        expect(() => accountGuard(ctx())).toThrowError(redirectTo("/login"));
    });

    it("lets a logged-in user into /account", () => {
        expect(() =>
            accountGuard(ctx({ user: { id: "u1", role: "player" } })),
        ).not.toThrow();
    });

    it("redirects guests away from /admin", () => {
        expect(() => adminGuard(ctx())).toThrowError(redirectTo("/login"));
    });

    it("renders 403 for non-admin users", () => {
        expect(() =>
            adminGuard(ctx({ user: { id: "u1", role: "player" } })),
        ).toThrowError(statusCode(403));
    });

    it("lets an admin into /admin", () => {
        expect(() =>
            adminGuard(ctx({ user: { id: "u1", role: "admin" } })),
        ).not.toThrow();
    });

    it("redirects today's archive date to /play", async () => {
        await expect(
            archiveData(ctx({ date: "2026-03-10" })),
        ).rejects.toThrowError(redirectTo("/play"));
    });

    it("renders 404 for an invalid archive date", async () => {
        await expect(
            archiveData(ctx({ date: "2026-3-1" })),
        ).rejects.toThrowError(statusCode(404));
    });

    it("renders 404 for a future archive date", async () => {
        await expect(
            archiveData(ctx({ date: "2026-03-11" })),
        ).rejects.toThrowError(statusCode(404));
    });

    it("returns the past challenge", async () => {
        const challenge = challengeFixture(false, false);
        vi.mocked(getChallengeForClient).mockResolvedValue(
            challenge as Challenge,
        );

        await expect(archiveData(ctx({ date: "2026-03-09" }))).resolves.toEqual(
            { challenge },
        );
    });

    it("renders 404 when the archive date has no challenge", async () => {
        vi.mocked(getChallengeForClient).mockResolvedValue(null);

        await expect(
            archiveData(ctx({ date: "2026-03-09" })),
        ).rejects.toThrowError(statusCode(404));
    });

    it("redirects guests from /debrief to login", async () => {
        vi.mocked(getChallengeForClient).mockResolvedValue(
            challengeFixture(true, false) as Challenge,
        );

        await expect(debriefData(ctx())).rejects.toThrowError(
            redirectTo("/login?redirect=/debrief"),
        );
    });

    it("redirects non-winners from /debrief to /play", async () => {
        vi.mocked(getChallengeForClient).mockResolvedValue(
            challengeFixture(false, false) as Challenge,
        );

        await expect(
            debriefData(ctx({ user: { id: "u1" } })),
        ).rejects.toThrowError(redirectTo("/play"));
    });

    it("redirects free-play sessions from /debrief to /play", async () => {
        vi.mocked(getChallengeForClient).mockResolvedValue(
            challengeFixture(true, true) as Challenge,
        );

        await expect(
            debriefData(ctx({ user: { id: "u1" } })),
        ).rejects.toThrowError(redirectTo("/play"));
    });

    it("redirects home when today has no challenge", async () => {
        vi.mocked(getChallengeForClient).mockResolvedValue(null);

        await expect(
            debriefData(ctx({ user: { id: "u1" } })),
        ).rejects.toThrowError(redirectTo("/"));
    });
});
