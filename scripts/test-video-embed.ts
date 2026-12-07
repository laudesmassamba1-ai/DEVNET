/**
 * Contrat de `lib/video-embed` — les liens vidéo du fil.
 *
 * Une fonction pure, donc des vérifications pures : chaque forme de
 * partage réelle doit être reconnue, et tout ce qui n'est pas une vidéo
 * doit retomber en `null` — c'est le `null` qui envoie le lien vers la
 * carte d'article. Lancement : `npm run test:video-embed`.
 */
import assert from "node:assert/strict";
import { parseVideoUrl, providerLabel } from "../lib/video-embed";

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

ok("YouTube — watch, identifiant extrait et miniature calculée", () => {
  const embed = parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.ok(embed);
  assert.equal(embed?.kind, "plateforme");
  if (embed?.kind === "plateforme") {
    assert.equal(embed.provider, "youtube");
    assert.equal(embed.id, "dQw4w9WgXcQ");
    assert.ok(embed.thumbnail.includes("dQw4w9WgXcQ"));
    assert.ok(embed.embedUrl.includes("youtube-nocookie.com/embed/dQw4w9WgXcQ"));
  }
});

ok("YouTube — youtu.be, shorts, live et embed", () => {
  for (const url of [
    "https://youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://m.youtube.com/live/dQw4w9WgXcQ?feature=share",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
  ]) {
    assert.equal(parseVideoUrl(url)?.kind, "plateforme", url);
  }
});

ok("YouTube — une playlist sans vidéo n'est pas une vidéo", () => {
  assert.equal(parseVideoUrl("https://www.youtube.com/playlist?list=PLabc123"), null);
});

ok("Vimeo — identifiant numérique, sans miniature inventée", () => {
  const embed = parseVideoUrl("https://vimeo.com/76979871");
  assert.ok(embed);
  if (embed?.kind === "plateforme") {
    assert.equal(embed.provider, "vimeo");
    assert.equal(embed.thumbnail, "");
    assert.ok(embed.embedUrl.includes("player.vimeo.com/video/76979871"));
  }
});

ok("Dailymotion — dai.ly et la forme longue", () => {
  const short = parseVideoUrl("https://dai.ly/x8abcde");
  const long = parseVideoUrl("https://www.dailymotion.com/video/x8abcde");
  assert.equal(short?.kind, "plateforme");
  assert.equal(long?.kind, "plateforme");
  if (long?.kind === "plateforme") assert.ok(long.thumbnail.includes("x8abcde"));
});

ok("Fichier direct — mp4, webm, ogv reconnus", () => {
  for (const url of [
    "https://cdn.example.com/clip.mp4",
    "https://cdn.example.com/clip.webm?t=2",
    "https://cdn.example.com/clip.ogv",
  ]) {
    const embed = parseVideoUrl(url);
    assert.equal(embed?.kind, "fichier", url);
    if (embed?.kind === "fichier") assert.equal(embed.src, url);
  }
});

ok("Un article ordinaire n'est pas une vidéo", () => {
  assert.equal(parseVideoUrl("https://devnet.africa/blog/une-article.html"), null);
  assert.equal(parseVideoUrl("https://example.com/report.pdf"), null);
  assert.equal(parseVideoUrl("pas une adresse"), null);
});

ok("providerLabel nomme la plateforme, et « Vidéo » pour un fichier", () => {
  const yt = parseVideoUrl("https://youtu.be/dQw4w9WgXcQ");
  const file = parseVideoUrl("https://cdn.example.com/clip.mp4");
  assert.equal(providerLabel(yt!), "YouTube");
  assert.equal(providerLabel(file!), "Vidéo");
});

console.log(`\n${passed} tests OK (video-embed)`);
