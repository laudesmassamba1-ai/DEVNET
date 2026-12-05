import assert from "node:assert/strict";
import { demoFrom } from "../lib/demo/query";
import { resetStore } from "../lib/demo/store";
import { saveSessionId } from "../lib/demo/session";

let checks = 0;
function check(label: string, condition: boolean): void {
  assert.ok(condition, label);
  checks++;
  console.log(`✓ ${label}`);
}

async function main() {
  resetStore();
  saveSessionId("u-koffi"); // modérateur de c-1

  const first = await demoFrom("community_post_votes").insert({
    community_id: "c-1", post_id: "p-5", user_id: "u-koffi", vote: 1,
  }).select("post_id, vote").single();
  check("un utilisateur connecté peut voter sur une publication de la communauté", first.error === null);
  check("le vote positif est conservé tel quel", (first.data as { vote: number } | null)?.vote === 1);

  const changed = await demoFrom("community_post_votes").update({ vote: -1 })
    .eq("community_id", "c-1").eq("post_id", "p-5").eq("user_id", "u-koffi");
  check("un utilisateur peut changer le sens de son vote", changed.error === null);
  const afterChange = await demoFrom("community_post_votes").select("vote")
    .eq("post_id", "p-5").eq("user_id", "u-koffi").single();
  check("le changement remplace la voix au lieu d'en créer une seconde",
    (afterChange.data as { vote: number } | null)?.vote === -1);

  const duplicate = await demoFrom("community_post_votes").insert({
    community_id: "c-1", post_id: "p-5", user_id: "u-koffi", vote: 1,
  });
  check("une seule voix par personne et publication", duplicate.error !== null);

  const invalid = await demoFrom("community_post_votes").insert({
    community_id: "c-1", post_id: "p-5", user_id: "u-koffi", vote: 0,
  });
  check("un vote neutre n'est pas stocké", invalid.error !== null);

  const wrongCommunity = await demoFrom("community_post_votes").insert({
    community_id: "c-1", post_id: "p-3", user_id: "u-koffi", vote: 1,
  });
  check("un post d'une autre communauté ne peut pas être ciblé", wrongCommunity.error !== null);

  const forged = await demoFrom("community_post_votes").update({ user_id: "u-zainab" })
    .eq("post_id", "p-5").eq("user_id", "u-koffi");
  check("l'identité du votant est immuable", forged.error !== null);

  saveSessionId("u-marcus"); // membre simple
  const readable = await demoFrom("community_post_votes").select("vote").eq("post_id", "p-5");
  check("les membres autorisés lisent le résultat", (readable.data ?? []).length === 1);
  const forbiddenDelete = await demoFrom("community_post_votes").delete()
    .eq("post_id", "p-5").eq("user_id", "u-koffi");
  check("personne ne peut retirer le vote d'un autre", (forbiddenDelete.data ?? []).length === 0);

  await demoFrom("community_post_votes").insert({
    community_id: "c-1", post_id: "p-5", user_id: "u-marcus", vote: 1,
  });
  const total = await demoFrom("community_post_votes").select("vote").eq("post_id", "p-5");
  const score = ((total.data ?? []) as { vote: number }[]).reduce((sum, row) => sum + row.vote, 0);
  check("le score est exactement la somme des votes", score === 0);

  saveSessionId("u-koffi");
  await demoFrom("community_post_votes").delete().eq("post_id", "p-5").eq("user_id", "u-koffi");
  const remaining = await demoFrom("community_post_votes").select("vote").eq("post_id", "p-5");
  check("un utilisateur peut retirer uniquement sa voix", (remaining.data ?? []).length === 1);

  saveSessionId(null);
  console.log(`\\n✓ Votes communautaires — ${checks} vérifications.`);
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
