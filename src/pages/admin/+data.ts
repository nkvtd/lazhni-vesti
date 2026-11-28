import type { PageContextServer } from "vike/types";
import { getWeeklyContests } from "../../database/drizzle/queries/contests";
import {
    getPendingStagedArticles,
    getUpcomingAndPublishedChallenges,
} from "../../database/drizzle/queries/staging";
import { getMkDateString } from "../../database/drizzle/queries/util";

export type Data = Awaited<ReturnType<typeof data>>;

export async function data(pageContext: PageContextServer) {
    const [stagedArticles, upcomingChallenges, contests] = await Promise.all([
        getPendingStagedArticles(pageContext.db),
        getUpcomingAndPublishedChallenges(pageContext.db),
        getWeeklyContests(pageContext.db),
    ]);

    return {
        today: getMkDateString(),
        stagedArticles,
        upcomingChallenges,
        contests,
    };
}
