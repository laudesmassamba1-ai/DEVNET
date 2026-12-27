/** Les comptes d'une manche se font sur l'appareil de l'hôte : ils doivent être exacts. */
import { countBallots, draw, fastest, leaders, percents, plainWord, reached, votesOf, wordsOf, type Ballot } from "../lib/live-count";
import type { LiveRound } from "../lib/types";

let passed = 0;
const failures: string[] = [];
const same = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed += 1;
  else failures.push(`${name} : ${JSON.stringify(got)} au lieu de ${JSON.stringify(want)}`);
};
const vote = (choice: number | null, at = 0, word: string | null = null): Ballot => ({ choice, word, at });

same("un sondage compte chaque choix", votesOf(countBallots("sondage", 3, [vote(0), vote(2), vote(2)])), [1, 0, 2]);
same("un choix hors liste ne compte pas", votesOf(countBallots("quiz", 2, [vote(0), vote(7), vote(-1), vote(null)])), [1, 0]);
same("sans réponse, tout est à zéro", votesOf(countBallots("sondage", 2, [])), [0, 0]);
same(
  "le nuage range les mots par nombre, puis par ordre alphabétique",
  wordsOf(countBallots("nuage", 0, ["go", "rust", "rust", "c"].map((word) => vote(null, 0, word)))),
  [["rust", 2], ["c", 1], ["go", 1]],
);
const crowd = Array.from({ length: 200 }, (_, i) => vote(null, 0, `mot${i}`));
same("un nuage immense reste envoyable", wordsOf(countBallots("nuage", 0, crowd)).length <= 40, true);

same("trois tiers font 100", percents([1, 1, 1]), [34, 33, 33]);
same("aucune voix, aucune part", percents([0, 0]), [0, 0]);
for (let seed = 1; seed <= 400; seed += 1) {
  const counts = Array.from({ length: 2 + (seed % 4) }, (_, i) => 1 + ((seed * 7919 * (i + 3)) % 97));
  const parts = percents(counts);
  const total = parts.reduce((sum, one) => sum + one, 0);
  const fair = parts.every((part, i) => Math.abs(part - (counts[i] * 100) / counts.reduce((sum, one) => sum + one, 0)) < 1);
  if (total !== 100 || !fair) failures.push(`parts fausses pour ${counts} : ${parts}`);
  else passed += 1;
}

same("en tête, avec égalité", leaders([3, 1, 3]), [0, 2]);
same("personne en tête sans voix", leaders([0, 0]), []);
same(
  "les trois plus rapides, dans l'ordre, et seulement s'ils ont trouvé",
  fastest(new Map([["a", vote(1, 40)], ["b", vote(0, 10)], ["c", vote(1, 20)], ["d", vote(1, 30)], ["e", vote(1, 50)]]), 1),
  ["c", "d", "a"],
);

same("un tirage vide ne donne personne", draw([]), null);
// 2^32 n'est pas un multiple de 3 : le dernier nombre favoriserait le premier nom, il se retire.
const numbers = [2 ** 32 - 1, 5];
same("un nombre qui fausserait le tirage est rejeté", draw(["a", "b", "c"], () => numbers.shift()!), "c");
const tally: Record<string, number> = { a: 0, b: 0, c: 0 };
for (let i = 0; i < 9000; i += 1) tally[draw(["a", "b", "c"])!] += 1;
same("chacun a la même chance", Object.values(tally).every((n) => n > 2700 && n < 3300), true);

same("un mot se compte sans casse ni espaces", plainWord("  Type   Script "), "type script");
same("un mot est borné", plainWord("a".repeat(60)).length, 24);

const goal = { kind: "objectif", goal_kind: "coeur", target: 50, base: 12 } as LiveRound;
same("un objectif part de son point de départ", reached(goal, { flamme: 900, coeur: 30, eclair: 0 }), 18);
same("un objectif ne dépasse pas", reached(goal, { flamme: 0, coeur: 400, eclair: 0 }), 50);
same("un objectif ne recule pas sous zéro", reached(goal, { flamme: 0, coeur: 3, eclair: 0 }), 0);

if (failures.length > 0) {
  console.error(failures.map((one) => `  - ${one}`).join("\n"));
  process.exit(1);
}
console.log(`live-rounds : ${passed} vérifications passent.`);
