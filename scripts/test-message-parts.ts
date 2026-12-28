/** Les parts d'un message : mise en forme, sondage, citations, fichiers. */
import assert from "node:assert/strict";
import { cleanFileName, extensionOf, fileMatches, fileMime, fileSize } from "../lib/files";
import { durationLabel, eventLine } from "../lib/message-events";
import { blocks, inline, onlyEmojis, plainText } from "../lib/message-format";
import { messagePollProblem, pollText, readPoll, tally, withVote } from "../lib/message-poll";
import { dayHeading, extractOf, follows, mentionsIn, toneOf } from "../lib/message-thread";

let passed = 0;
const same = (label: string, got: unknown, want: unknown) => { assert.deepEqual(got, want, label); passed += 1; };
const kinds = (text: string) => inline(text).map((run) => run.kind);

// Mise en forme
same("gras à une étoile", kinds("un *mot* ici"), ["text", "bold", "text"]);
same("gras à deux étoiles", kinds("**mot**"), ["bold"]);
same("italique, barré, caché", kinds("_a_ ~b~ ||c||"), ["italic", "text", "strike", "text", "hidden"]);
same("un calcul reste un calcul", kinds("2 * 3 * 4"), ["text"]);
same("un nom technique reste entier", kinds("__init__ et snake_case_long"), ["text"]);
same("une adresse garde ses signes", kinds("https://devnet.dev/a_b_c et ~oui~"), ["text", "strike"]);
same("le code ne se met pas en forme", inline("`*a*`"), [{ kind: "code", text: "*a*" }]);
same("gras dans italique", (inline("_a *b* c_")[0] as { runs: { kind: string }[] }).runs.map((one) => one.kind), ["text", "bold", "text"]);
same("citation puis ligne", blocks("> dit\nréponse").map((one) => one.kind), ["quote", "line"]);
const code = blocks("vois ```ts\nconst a = 1;\n``` ok");
same("bloc de code", code.map((one) => one.kind), ["line", "code", "line"]);
same("langage du bloc", (code[1] as { lang: string; text: string }).lang, "ts");
same("texte du bloc intact", (code[1] as { text: string }).text.trim(), "const a = 1;");
same("aperçu sans signes, caché resté caché", plainText("*Oui* ||secret||\n> cité"), "Oui ••• cité");
same("trois emojis seuls", [onlyEmojis("🔥🔥"), onlyEmojis("🔥 oui"), onlyEmojis("")], [true, false, false]);
const long = "*".repeat(4000) + "a".repeat(4000);
const start = Date.now();
blocks(long); blocks("||a".repeat(2000)); blocks("_a ".repeat(2000));
assert.ok(Date.now() - start < 1500, "un texte tordu ne bloque pas l'écran"); passed += 1;

// Sondage
const draft = { question: " Quand ? ", options: ["Lundi", " ", "Mardi"], many: false };
same("le texte du sondage", pollText(draft), "Quand ?\nLundi\nMardi");
same("il se relit", readPoll(pollText(draft)), { question: "Quand ?", options: ["Lundi", "Mardi"] });
same("il faut deux réponses", Boolean(messagePollProblem({ ...draft, options: ["Lundi"] })), true);
same("pas deux fois la même", Boolean(messagePollProblem({ ...draft, options: ["Lundi", "lundi "] })), true);
let votes = withVote([{ choice: 0, user_id: "b" }], "a", 0, true, false);
votes = withVote(votes, "a", 1, true, false);
same("un seul choix : le vote se déplace", tally(["L", "M"], votes, "a").map((one) => [one.voters.length, one.mine, one.share]), [[1, false, 50], [1, true, 50]]);
votes = withVote(votes, "a", 0, true, true);
same("plusieurs choix : la part se compte en votants", tally(["L", "M"], votes, "a").map((one) => one.share), [100, 50]);

// Citer
const people = [{ id: "1", pseudo: "koffi" }, { id: "2", pseudo: "koffi_dev" }, { id: "3", pseudo: "awa" }];
same("citer une personne", mentionsIn("salut @koffi_dev", people), ["2"]);
same("casse et ponctuation", mentionsIn("@AWA, tu viens ?", people), ["3"]);
same("une adresse n'est pas une citation", mentionsIn("moi@awa.dev", people), []);
same("tout le monde", mentionsIn("@tous réunion", people).sort(), ["1", "2", "3"]);

// Fil
const at = (time: string, author = "a") => ({ id: time, author_id: author, created_at: `2026-12-28T${time}:00.000Z` }) as Parameters<typeof follows>[0];
same("deux messages rapprochés se suivent", follows(at("10:00"), at("10:01")), true);
same("un autre auteur coupe", follows(at("10:00"), at("10:01", "b")), false);
same("une heure coupe", follows(at("10:00"), at("11:30")), false);
same("aujourd'hui et hier", [dayHeading("2026-12-28T10:00:00", new Date("2026-12-28T12:00:00")), dayHeading("2026-12-27T10:00:00", new Date("2026-12-28T12:00:00"))], ["Aujourd'hui", "Hier"]);
same("extrait coupé", extractOf("a".repeat(80)).length, 66);
assert.ok([1, 2, 3, 4, 5, 6].includes(toneOf("x"))); passed += 1;

// Lignes de service
const names = new Map([["a", "Awa"], ["k", "Koffi"]]);
const line = (event: string, author: string, targets: string[] = [], note = "") => eventLine({ event, author_id: author, author_name: "", event_targets: targets, event_note: note } as Parameters<typeof eventLine>[0], names, "k");
assert.match(line("cree", "k", [], "Cours"), /^Tu as créé/); passed += 1;
assert.match(line("ajoute", "a", ["k"]), /Awa.*t'a ajouté/); passed += 1;
same("durée affichée", [durationLabel(0), Boolean(durationLabel(86400))], [null, true]);

// Fichiers
same("type d'un fichier", [Boolean(fileMime("a.pdf")), fileMime("virus.exe"), extensionOf("A.TAR.GZ")], [true, null, "gz"]);
same("un faux PDF est refusé", [fileMatches("a.pdf", new TextEncoder().encode("%PDF-1.7 x")), fileMatches("a.pdf", new TextEncoder().encode("<html>"))], [true, false]);
assert.ok(!/[\\/\r\n"]/.test(cleanFileName('../a/b"\r\nc.pdf'))); passed += 1;
same("taille lisible", fileSize(4096), "4 Ko");

console.log(`Messages, parts : ${passed} passés, 0 échoué`);
