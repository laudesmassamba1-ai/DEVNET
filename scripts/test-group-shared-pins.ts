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
  saveSessionId("u-koffi"); // modérateur de g-1

  const created = await demoFrom("group_message_pins").insert({
    group_id: "g-1",
    channel_id: "ch-3",
    message_id: "gm-3",
    pinned_by: "u-koffi",
    created_at: new Date().toISOString(),
  }).select("message_id").single();
  check("un modérateur peut épingler un message pour le salon", created.error === null);

  const duplicate = await demoFrom("group_message_pins").insert({
    group_id: "g-1",
    channel_id: "ch-3",
    message_id: "gm-3",
    pinned_by: "u-koffi",
  });
  check("une épingle de salon est unique par message", duplicate.error !== null);

  const wrongChannel = await demoFrom("group_message_pins").insert({
    group_id: "g-1",
    channel_id: "ch-1",
    message_id: "gm-3",
    pinned_by: "u-koffi",
  });
  check("un message ne peut pas être épinglé dans un autre canal", wrongChannel.error !== null);

  saveSessionId("u-zainab"); // membre de g-1
  const visible = await demoFrom("group_message_pins")
    .select("message_id")
    .eq("group_id", "g-1")
    .eq("channel_id", "ch-3");
  check("les membres voient les épingles partagées", (visible.data as unknown[] | null)?.length === 1);

  const forbiddenInsert = await demoFrom("group_message_pins").insert({
    group_id: "g-1",
    channel_id: "ch-3",
    message_id: "gm-2",
    pinned_by: "u-zainab",
  });
  check("un membre simple ne peut pas épingler pour tous", forbiddenInsert.error !== null);

  await demoFrom("group_message_pins")
    .delete()
    .eq("group_id", "g-1")
    .eq("message_id", "gm-3");
  const afterDelete = await demoFrom("group_message_pins")
    .select("message_id")
    .eq("group_id", "g-1");
  check("un membre simple ne peut pas retirer l'épingle partagée", (afterDelete.data as unknown[] | null)?.length === 1);

  saveSessionId("u-koffi");
  await demoFrom("group_message_pins")
    .delete()
    .eq("group_id", "g-1")
    .eq("message_id", "gm-3");
  const removed = await demoFrom("group_message_pins")
    .select("message_id")
    .eq("group_id", "g-1");
  check("un modérateur peut retirer l'épingle partagée", (removed.data as unknown[] | null)?.length === 0);

  saveSessionId(null);
  console.log(`\n✓ Épingles partagées des groupes — ${checks} vérifications.`);
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
