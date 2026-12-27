/** Un mentorat accepté ou une candidature retenue ouvre la conversation, sans se suivre. */
import { api, usingDemoData } from "@/lib/api/client";

export async function workTogether(me: string, other: string): Promise<boolean> {
  if (usingDemoData()) return false;
  const [mentoring, mine, theirs] = await Promise.all([
    api.from("mentor_requests").select("mentor_id, mentee_id").eq("state", "acceptee").or(`mentor_id.eq.${other},mentee_id.eq.${other}`).limit(1),
    api.from("job_applications").select("offer_id, offer:job_offers(author_id)").eq("user_id", me).eq("state", "retenue").limit(50),
    api.from("job_applications").select("offer_id").eq("user_id", other).eq("state", "retenue").limit(1),
  ]);
  return Boolean(
    (mentoring.data as unknown[] | null)?.length
    || (mine.data as { offer: { author_id: string } | null }[] | null)?.some((one) => one.offer?.author_id === other)
    || (theirs.data as unknown[] | null)?.length,
  );
}
