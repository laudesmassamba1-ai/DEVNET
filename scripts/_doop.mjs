#!/usr/bin/env node
// Client MCP pour Doop (streamable HTTP, jeton OAuth dans ~/.perch/doop-token.json).
// Usage :
//   node scripts/_doop.mjs tools
//   node scripts/_doop.mjs call <outil> '<json-args>'
import fs from "node:fs";
import os from "node:os";

const jetonFile = `${os.homedir()}/.perch/doop-token.json`;
if (!fs.existsSync(jetonFile)) {
  console.error("Jeton Doop absent : lancer d'abord node scripts/_doop_oauth.mjs");
  process.exit(1);
}
const jeton = JSON.parse(fs.readFileSync(jetonFile, "utf8"));
const URL_MCP = "https://doop.design/mcp";
const entetes = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
  Authorization: `Bearer ${jeton.access_token}`,
};

const [,, commande, outil, argsJson] = process.argv;
let session = null;

async function appel(body, withSession = true) {
  const r = await fetch(URL_MCP, {
    method: "POST",
    headers: { ...entetes, ...(withSession && session ? { "Mcp-Session-Id": session } : {}) },
    body: JSON.stringify(body),
  });
  const sid = r.headers.get("mcp-session-id");
  if (sid) session = sid;
  const texte = await r.text();
  const lignes = texte.split("\n").filter((l) => l.startsWith("data: "));
  if (!lignes.length) return { statut: r.status, brut: texte };
  // Dernier bloc JSONRPC complet (les reponses precedentes sont des notifications).
  for (let i = lignes.length - 1; i >= 0; i -= 1) {
    try {
      const j = JSON.parse(lignes[i].slice(6));
      if (j.result || j.error) return j;
    } catch { /* bloc incomplet */ }
  }
  return { brut: texte };
}

// Initialisation + notification, comme le protocole l'exige.
const init = await appel({
  jsonrpc: "2.0", id: 0, method: "initialize",
  params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "perch-saffron", version: "1.0" } },
}, false);
const info = init.result?.serverInfo;
console.error("init:", info ? `${info.name} ${info.version}` : JSON.stringify(init).slice(0, 300));
await appel({ jsonrpc: "2.0", method: "notifications/initialized" }).catch(() => {});

if (commande === "tools") {
  const reponse = await appel({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  const outils = reponse.result?.tools ?? [];
  for (const t of outils) {
    const entrees = Object.keys(t.inputSchema?.properties ?? {});
    console.log(`${t.name} (${entrees.join(", ")}) :: ${String(t.description ?? "").slice(0, 130).replace(/\n/g, " ")}`);
  }
  console.log(`TOTAL=${outils.length}`);
} else if (commande === "call") {
  // Les payloads trop lourds passent par un fichier (@fichier) au lieu de la ligne de commande.
  const args = argsJson
    ? JSON.parse(argsJson.startsWith("@") ? fs.readFileSync(argsJson.slice(1), "utf8") : argsJson)
    : {};
  const reponse = await appel({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: outil, arguments: args } });
  const contenu = reponse.result?.content;
  const brut = Array.isArray(contenu) ? contenu.map((c) => c.text ?? JSON.stringify(c)).join("\n") : JSON.stringify(reponse);
  if (process.env.DOOP_OUT) { fs.writeFileSync(process.env.DOOP_OUT, brut); console.log("ECRIT " + process.env.DOOP_OUT + " (" + brut.length + " octets)"); }
  else console.log(brut.slice(0, 4000));
  if (reponse.error) console.error("ERREUR:", JSON.stringify(reponse.error).slice(0, 500));
} else {
  console.error("commandes : tools | call <outil> '<json>'");
  process.exit(1);
}