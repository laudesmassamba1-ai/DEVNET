/** La banque de questions, le tirage et la correction, sans base de données. */
import assert from "node:assert/strict";
import { guardLoops } from "../lib/cours/boucles";
import { QUESTIONS } from "../lib/cours/examens/questions";
import { cleanName, FINAL, missingFor, PASS, sizeOf } from "../lib/cours/examens/regles";
import { draw, grade, newCode, show } from "../lib/cours/examens/tirage";

assert.equal(QUESTIONS.length, 108);
assert.equal(new Set(QUESTIONS.map((one) => one.id)).size, 108);
for (let month = 1; month <= 6; month += 1) assert.equal(QUESTIONS.filter((one) => Math.ceil(one.day / 30) === month).length, 18, `mois ${month}`);
for (const one of QUESTIONS) {
  assert.equal(one.choices.length, 4, one.id);
  assert.equal(new Set(one.choices).size, 4, `${one.id} : deux choix identiques`);
}
/* Cocher la réponse la plus longue ne doit pas suffire. */
const longest = QUESTIONS.filter((one) => one.choices.slice(1).every((other) => other.length < one.choices[0].length)).length;
assert.ok(longest / QUESTIONS.length < 0.35, `${longest} bonnes réponses sont les plus longues`);

for (const exam of [1, 2, 3, 4, 5, 6, FINAL]) {
  const picks = draw(exam);
  assert.equal(picks.length, sizeOf(exam));
  assert.equal(new Set(picks.map(([id]) => id)).size, picks.length, "aucune question en double");
  const shown = show(picks);
  assert.ok(shown.every((one) => Object.keys(one).every((key) => ["id", "text", "code", "choices"].includes(key))), "rien d'autre ne part au navigateur");
  const right = Object.fromEntries(picks.map(([id, order]) => [id, order.indexOf(0)]));
  assert.deepEqual([grade(picks, right).score, grade(picks, right).passed], [picks.length, true]);
  assert.deepEqual([grade(picks, {}).score, grade(picks, null).passed], [0, false]);
  const need = Math.ceil(picks.length * PASS);
  const some = (n: number) => Object.fromEntries(picks.slice(0, n).map(([id, order]) => [id, order.indexOf(0)]));
  assert.equal(grade(picks, some(need)).passed, true, `examen ${exam} : ${need} suffisent`);
  assert.equal(grade(picks, some(need - 1)).passed, false, `examen ${exam} : ${need - 1} ne suffisent pas`);
}

const month1 = Array.from({ length: 30 }, (_, i) => i + 1);
assert.equal(missingFor(1, month1, []), 0);
assert.equal(missingFor(1, month1.slice(1), []), 1);
assert.equal(missingFor(2, month1, []), 30);
assert.equal(missingFor(FINAL, [], [1, 2, 3]), 3);
assert.match(newCode(), /^DN-[A-HJ-KM-NP-Z2-9]{5}-[A-HJ-KM-NP-Z2-9]{5}$/);
assert.equal(cleanName("  Koffi   Mensah "), "Koffi Mensah");
assert.ok(!cleanName("x"));

assert.match(guardLoops("while (true) { a(); }"), /__tour\(\)/);
assert.doesNotMatch(guardLoops("const a = [1].map((x) => x);"), /__tour/);
console.log(`Examens : 108 questions, 7 sujets tirés et corrigés, ${longest} bonnes réponses plus longues que les autres.`);
