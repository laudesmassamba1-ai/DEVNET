import { fold } from "@/lib/fold";

/** Les emojis proposés pour réagir, par famille. */
export const EMOJI_FAMILIES: { label: string; emojis: string[]; /** Les mots qui les font trouver, dans le même ordre, sans accent. */ names: string[] }[] = [
  { label: "Visages", emojis: "😀 😂 🤣 😊 😍 🥰 😘 😜 🤪 😎 🤩 🥳 🤔 🤨 🙄 😴 🥱 😬 😮 😱 😢 😭 😤 😡 🤯 😳 🥺 😅 🤗 🤭 🤫 🤐 🫡 🫠 😇 🤓 🤖 👻 💀 🤡".split(" "), names: "sourire|rire|mort de rire|content|amour|calin|bisou|clin langue|fou|lunettes cool|etoiles|fete|reflechir|doute|yeux au ciel|dormir|bailler gene|gene grimace|surpris|peur|triste|pleurer|agace|colere|explose|rouge|supplier|sueur|accolade|oups|chut|muet|salut|fondu|ange|intello|robot|fantome|crane|clown".split("|") },
  { label: "Mains", emojis: "👍 👎 👏 🙌 🙏 🤝 👌 ✌️ 🤞 🤙 💪 👋 ✋ 👊 ✊ 🫶 👀 🧠 🫵 👉".split(" "), names: "pouce oui bravo|pouce bas non|applaudir bravo|mains levees|merci priere|accord poignee|parfait ok|victoire|chance doigts|appel|force muscle|coucou salut|main stop|poing check|poing leve|coeur mains|yeux regarde|cerveau|toi|doigt droite".split("|") },
  { label: "Cœurs", emojis: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💯 💥 🔥 ✨ ⭐ 🌟 🎉 🎊 🏆 🥇 🎯".split(" "), names: "coeur rouge|coeur orange|coeur jaune|coeur vert|coeur bleu|coeur violet|coeur noir|coeur blanc|coeur brise|cent parfait|boum|feu|etincelles|etoile|etoile brille|fete confettis|boule fete|coupe trophee|medaille|cible".split("|") },
  { label: "Travail", emojis: "✅ ❌ ❓ ❗ ⚠️ 🚀 🐛 🔧 🔨 ⚙️ 💡 📌 📎 📝 📚 💻 ⌨️ 🖥️ 📱 🔒 🔑 📦 🧪 📈 📉 🗑️ ⏳ ⏰ 📅 🔗".split(" "), names: "ok fait valide|non croix|question|important|attention|fusee lance|bug|cle outil|marteau|reglages|idee|epingle|trombone|note ecrire|livres|ordinateur code|clavier|ecran|telephone|cadenas|clef|paquet|test|hausse|baisse|poubelle|sablier attente|reveil|date agenda|lien".split("|") },
  { label: "Le reste", emojis: "☕ 🍕 🍔 🥐 🍿 🍎 🎂 🍻 🌍 🌞 🌙 ⚡ 🌈 🌧️ 🐶 🐱 🦁 🐢 🐍 🐧 🦀 🐳 ⚽ 🏀 🎮 🎧 🎵 📷 🚗 🏠".split(" "), names: "cafe|pizza|burger|croissant|popcorn|pomme|gateau anniversaire|sante|monde|soleil|lune|eclair|arc en ciel|pluie|chien|chat|lion|tortue|serpent python|linux pingouin|crabe rust|baleine docker|foot|basket|jeu|casque|musique|photo|voiture|maison".split("|") },
];

/** Les emojis qui répondent à un mot : « feu », « bravo ». */
export function findEmojis(word: string, max = 40): { emoji: string; name: string }[] {
  const needle = fold(word.trim()).replaceAll("_", " ").replaceAll("œ", "oe");
  if (!needle) return [];
  const all = EMOJI_FAMILIES.flatMap((one) => one.emojis.map((emoji, i) => ({ emoji, name: one.names[i] })));
  const starts = (name: string) => name.split(" ").some((part) => part.startsWith(needle)) || name.startsWith(needle);
  return all.filter((one) => one.name.includes(needle)).sort((a, b) => Number(starts(b.name)) - Number(starts(a.name))).slice(0, max);
}

const RECENT = "devnet:emojis";
export function recentEmojis(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((one): one is string => typeof one === "string").slice(0, 12) : [];
  } catch { return []; }
}
export function noteEmoji(emoji: string): void {
  try { window.localStorage.setItem(RECENT, JSON.stringify([emoji, ...recentEmojis().filter((one) => one !== emoji)].slice(0, 12))); } catch { /* sans mémoire, la liste reste entière */ }
}
