#!/usr/bin/env node
// Client MCP pour Google Stitch (streamable HTTP).
// Usage :
//   node scripts/_stitch.mjs tools
//   node scripts/_stitch.mjs call <outil> '<json-args>'
// Le jeton API est dans ~/.perch/mcp.json (serveur "stitch").
import fs from "node:fs";
import os from "node:os";

const config = JSON.parse(fs.readFileSync(`${os.homedir()}/.perch/mcp.json`, "utf8"));
const stitch = config.servers?.stitch;
if (!stitch?.url) {
  console.error("Serveur stitch absent de ~/.perch/mcp.json");
  process.exit(1);
}
const URL_MCP = stitch.url;
const entetes = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
  ...(stitch.headers ?? {}),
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
  const ligne = texte.split("\n").find((l) => l.startsWith("data: "));
  if (!ligne) return { statut: r.status, brut: texte.slice(0, 1500) };
  try { return JSON.parse(ligne.slice(6)); } catch { return { brut: ligne.slice(6, 1500) }; }
}

// Ce serveur est stateless : il repond aux requetes sans session ni
// initialize. On envoie donc les appels directement.

if (commande === "tools") {
  const reponse = await appel({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  const outils = reponse.result?.tools ?? [];
  for (const t of outils) {
    const entrees = Object.keys(t.inputSchema?.properties ?? {}).join(", ");
    console.log(`${t.name} (${entrees}) :: ${String(t.description ?? "").slice(0, 130).replace(/\n/g, " ")}`);
  }
  console.log(`TOTAL=${outils.length}`);
} else if (commande === "call") {
  const args = argsJson ? JSON.parse(argsJson) : {};
  const reponse = await appel({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: outil, arguments: args } });
  const contenu = reponse.result?.content;
  const brut = Array.isArray(contenu) ? contenu.map((c) => c.text ?? JSON.stringify(c)).join("\n") : JSON.stringify(reponse).slice(0, 3000);
  if (process.env.STITCH_OUT) fs.writeFileSync(process.env.STITCH_OUT, brut);
  else console.log(brut.slice(0, 3000));
  if (reponse.error) console.error("ERREUR:", JSON.stringify(reponse.error).slice(0, 500));
} else {
  console.error("commandes : tools | call <outil> '<json>'");
  process.exit(1);
}