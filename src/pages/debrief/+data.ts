import { redirect } from "vike/abort";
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

    if (!challenge) throw redirect("/");
    if (!pageContext.user) throw redirect("/login?redirect=/debrief");
    if (!challenge.won || challenge.isFreePlay) throw redirect("/play");

    return { challenge, today };
}
