/**
 * Citations — mode démonstration.
 *
 * Exécuter avec : npx tsx scripts/test-quotes.ts
 *
 * On vérifie les quatre propriétés qui font d'une citation autre chose
 * qu'un repost : c'est une **nouvelle** publication, elle porte un
 * texte, l'original n'est pas modifié, et le compteur de citations est
 * un cache recalculé — jamais écrit par le client.
 */
import { demoFrom } from "../lib/demo/query";
import { resetStore } from "../lib/demo/store";
import { saveSessionId } from "../lib/demo/session";
import { MemoryFeedRepository } from "../modules/feed/infrastructure/memory/memory-feed-repository";

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}

async function main() {
  resetStore();
  saveSessionId("u-koffi");

  const before = await demoFrom("posts").select("quotes").eq("id", "p-2").single();
  const initial = (before.data as { quotes: number } | null)?.quotes ?? 0;

  const text = `probe-quote-${Date.now()}`;
  const inserted = await demoFrom("posts").insert({
    author_id: "u-koffi",
    text,
    quoted_post_id: "p-2",
  });
  check("citation acceptée", inserted.error === null, inserted.error);

  const after = await demoFrom("posts").select("quotes").eq("id", "p-2").single();
  check(
    "compteur de citations incrémenté",
    (after.data as { quotes: number } | null)?.quotes === initial + 1,
    { avant: initial, après: after.data },
  );

  const selfQuote = await demoFrom("posts").insert({
    id: "probe-self-quote",
    author_id: "u-koffi",
    text: "je me cite",
    quoted_post_id: "probe-self-quote",
  });
  check("auto-citation refusée", selfQuote.error !== null, selfQuote);
  check(
    "auto-citation : erreur de contrainte `check`",
    /posts_no_self_quote|23514/i.test(selfQuote.error?.message ?? ""),
    selfQuote.error?.message,
  );

  const moved = await demoFrom("posts")
    .update({ quoted_post_id: "p-3" })
    .eq("text", text);
  check("la cible d'une citation ne se réécrit pas", moved.error !== null, moved);

  const repository = new MemoryFeedRepository();
  const page = await repository.fetchPage({
    scope: "all",
    readerId: "u-koffi",
    before: null,
    pageSize: 60,
  });
  const quote = page.rows.find((row) => row.text === text);
  check("la citation est lue dans le fil", quote !== undefined);
  check("l'aperçu de l'original est joint", quote?.quoted?.id === "p-2", quote?.quoted?.id);
  check(
    "l'auteur de l'original est joint",
    quote?.quoted?.author?.pseudo === "aminata_dev",
    quote?.quoted?.author,
  );

  await demoFrom("posts").delete().eq("text", text);
  const restored = await demoFrom("posts").select("quotes").eq("id", "p-2").single();
  check(
    "supprimer la citation décrémente le compteur",
    (restored.data as { quotes: number } | null)?.quotes === initial,
    restored.data,
  );

  if (failures.length > 0) {
    console.error(`\n✗ ${failures.length} échec(s) :`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log(`✓ ${passed} assertions — citations`);
}

void main();
