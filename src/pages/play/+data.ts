import type { PageContextServer } from "vike/types";
import { getChallengeForClient } from "../../database/drizzle/queries/challenges";
import { getMkDateString } from "../../database/drizzle/queries/util";

export type Data = Awaited<ReturnType<typeof data>>;

export async function data(pageContext: PageContextServer) {
    const today = getMkDateString();
    const challenge = await getChallengeForClient(
        pageContext.db,
        today,
        pageContext.user?.id,
    );

    return { today, challenge };
}
