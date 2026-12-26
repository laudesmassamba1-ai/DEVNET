// Connexion OAuth Doop : enregistre un client public, lance un serveur local,
// ouvre le navigateur, echange le code contre un jeton, l'ecrit dans ~/.perch/doop-token.json.
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import { execFile } from "node:child_process";

const ISSUER = "https://doop.design";
const PORT = 31793;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const jetonFile = `${process.env.HOME}/.perch/doop-token.json`;

// Si un jeton valide existe deja, on n'en fait rien.
if (fs.existsSync(jetonFile)) {
  try {
    const t = JSON.parse(fs.readFileSync(jetonFile, "utf8"));
    if (t.access_token && (t.expires_at ?? 0) > Date.now() + 60_000) {
      console.log("TOKEN_DEJA_VALIDE");
      process.exit(0);
    }
  } catch {}
}

const decouverte = await (await fetch(`${ISSUER}/.well-known/oauth-authorization-server`)).json();
console.log("endpoints:", decouverte.authorization_endpoint, decouverte.token_endpoint, decouverte.registration_endpoint);

// 1. Enregistrement du client public (PKCE, pas de secret).
const enreg = await fetch(decouverte.registration_endpoint, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    client_name: "Perch Saffron (CLI)",
    redirect_uris: [REDIRECT],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  }),
});
const client = await enreg.json();
if (!client.client_id) {
  console.error("ECHEC_ENREGISTREMENT:", JSON.stringify(client).slice(0, 400));
  process.exit(1);
}
console.log("client_id:", client.client_id);

// 2. PKCE.
const verifier = crypto.randomBytes(48).toString("base64url");
const attendu = crypto.createHash("sha256").update(verifier).digest("base64url");
const etat = crypto.randomBytes(16).toString("base64url");

const urlAuth = `${decouverte.authorization_endpoint}?` + new URLSearchParams({
  response_type: "code",
  client_id: client.client_id,
  redirect_uri: REDIRECT,
  scope: "openid profile email offline_access",
  state: etat,
  code_challenge: attendu,
  code_challenge_method: "S256",
}).toString();

fs.writeFileSync("/tmp/doop_url.txt", urlAuth);
console.log("OUVRIR_LE_NAVIGATEUR: voir /tmp/doop_url.txt");
// Ouvre le navigateur du systeme (sans blocage).
execFile("xdg-open", [urlAuth], () => {});
// 3. Serveur local d'attente.
const code = await new Promise((res, rej) => {
  const serveur = http.createServer((req, rep) => {
    const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (u.pathname !== "/callback") { rep.writeHead(404); rep.end(); return; }
    const erreur = u.searchParams.get("error");
    if (erreur) { rep.end("Erreur: " + erreur); rej(new Error(erreur)); return; }
    rep.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    rep.end("<h1>Connecte a Doop</h1><p Tu peux fermer cet onglet.</p>");
    res(u.searchParams.get("code"));
    serveur.close();
  });
  serveur.listen(PORT, "127.0.0.1", () => console.log("serveur d'attente sur", PORT));
  setTimeout(() => rej(new Error("delai depasse (5 min)")), 300_000);
});


// 4. Echange du code.
const jetonR = await fetch(decouverte.token_endpoint, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT,
    client_id: client.client_id,
    code_verifier: verifier,
  }),
});
const jetons = await jetonR.json();
if (!jetons.access_token) {
  console.error("ECHEC_JETON:", JSON.stringify(jetons).slice(0, 400));
  process.exit(1);
}
fs.writeFileSync(jetonFile, JSON.stringify({
  access_token: jetons.access_token,
  refresh_token: jetons.refresh_token ?? null,
  expires_at: Date.now() + (jetons.expires_in ?? 3600) * 1000,
  client_id: client.client_id,
  token_endpoint: decouverte.token_endpoint,
}), { mode: 0o600 });
console.log("JETON_ENREGISTRE", jetonFile);
