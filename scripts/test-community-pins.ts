import assert from "node:assert/strict";
import { demoFrom } from "../lib/demo/query";
import { resetStore } from "../lib/demo/store";
import { saveSessionId } from "../lib/demo/session";

let checks = 0;
function check(label: string, condition: boolean): void {
  assert.ok(condition, label);
  checks += 1;
  console.log(`✓ ${label}`);
}

async function main() {
  resetStore();
  saveSessionId("u-koffi"); // modérateur de c-1
  const initial = ((await demoFrom("community_pinned_posts")
    .select("post_id")
    .eq("community_id", "c-1")).data as unknown[] | null)?.length ?? 0;

  const pinned = await demoFrom("community_pinned_posts").insert({
    community_id: "c-1",
    post_id: "p-5",
    pinned_by: "u-koffi",
    created_at: new Date().toISOString(),
  }).select("post_id").single();
  check("un modérateur peut épingler un post de sa communauté", pinned.error === null);

  const duplicate = await demoFrom("community_pinned_posts").insert({
    community_id: "c-1",
    post_id: "p-5",
    pinned_by: "u-koffi",
  });
  check("une publication ne peut être épinglée deux fois", duplicate.error !== null);

  const wrongCommunity = await demoFrom("community_pinned_posts").insert({
    community_id: "c-1",
    post_id: "p-3",
    pinned_by: "u-koffi",
  });
  check("un post d'une autre communauté ne peut pas être épinglé", wrongCommunity.error !== null);

  saveSessionId("u-marcus"); // membre simple de c-1
  const visible = await demoFrom("community_pinned_posts")
    .select("post_id")
    .eq("community_id", "c-1");
  check("les membres peuvent lire les épingles du fil", (visible.data as unknown[] | null)?.length === initial + 1);
  const forbiddenInsert = await demoFrom("community_pinned_posts").insert({
    community_id: "c-1",
    post_id: "p-7",
    pinned_by: "u-marcus",
  });
  check("un membre simple ne peut pas épingler", forbiddenInsert.error !== null);

  await demoFrom("community_pinned_posts")
    .delete()
    .eq("community_id", "c-1")
    .eq("post_id", "p-5");
  const afterForbiddenDelete = await demoFrom("community_pinned_posts")
    .select("post_id")
    .eq("community_id", "c-1");
  check("un membre simple ne peut pas retirer une épingle", (afterForbiddenDelete.data as unknown[] | null)?.length === initial + 1);

  saveSessionId("u-koffi");
  await demoFrom("community_pinned_posts")
    .delete()
    .eq("community_id", "c-1")
    .eq("post_id", "p-5");
  const removed = await demoFrom("community_pinned_posts")
    .select("post_id")
    .eq("community_id", "c-1");
  check("un modérateur peut retirer une épingle", (removed.data as unknown[] | null)?.length === initial);

  saveSessionId(null);
  console.log(`\n✓ Épingles de communauté — ${checks} vérifications.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
