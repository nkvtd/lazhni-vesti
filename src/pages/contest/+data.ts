import type { PageContextServer } from "vike/types";
import { getContestPageData } from "../../database/drizzle/queries/contests";

export type Data = Awaited<ReturnType<typeof data>>;

export async function data(pageContext: PageContextServer) {
    return getContestPageData(pageContext.db, pageContext.user?.id);
}
