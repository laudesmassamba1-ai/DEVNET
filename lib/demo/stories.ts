/**
 * Les gestes sur un statut, en démonstration.
 *
 * En production ils passent par `/api/stories` ; ici il n'y a pas de
 * serveur, donc l'appareil les garde. Rien n'est inventé : une vue ou un
 * j'aime n'existe que si quelqu'un, dans ce navigateur, l'a fait.
 */
import { api } from "@/lib/api/client";
import { fetchStickers } from "@/lib/stickers";
import type { PlacedSticker, PlaceStickerInput, StoryEntry, StoryViewerEntry } from "@/modules/stories";
import type { StoryWithAuthor, User } from "@/lib/types";

const KEY = "devnet.demo.statuts.v1";
type State = {
  likes: Record<string, string[]>;
  views: Record<string, { id: string; at: string }[]>;
  stickers: Record<string, PlacedSticker[]>;
};

function read(): State {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as State | null;
    if (raw?.likes && raw.views && raw.stickers) return raw;
  } catch {
    /* stockage illisible : on repart de rien */
  }
  return { likes: {}, views: {}, stickers: {} };
}

function change<T>(edit: (state: State) => T): T {
  const state = read();
  const out = edit(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* stockage plein : le geste ne survivra pas au rechargement */
  }
  return out;
}

async function me(): Promise<string | null> {
  const { data } = await api.auth.getUser();
  return data.user?.id ?? null;
}

export async function demoFeed(rows: StoryWithAuthor[]): Promise<StoryEntry[]> {
  const who = await me();
  const state = read();
  return rows.map((row) => {
    const mine = row.author_id === who;
    return {
      ...row,
      media: null,
      likes: mine ? (state.likes[row.id]?.length ?? 0) : 0,
      views: mine ? (state.views[row.id]?.length ?? 0) : 0,
      liked: Boolean(who && state.likes[row.id]?.includes(who)),
      seen: Boolean(who && state.views[row.id]?.some((view) => view.id === who)),
      stickers: state.stickers[row.id] ?? [],
    };
  });
}

export async function demoLike(storyId: string): Promise<{ liked: boolean; likes: number }> {
  const who = await me();
  return change((state) => {
    const list = state.likes[storyId] ?? [];
    const liked = Boolean(who && !list.includes(who));
    state.likes[storyId] = who ? (liked ? [...list, who] : list.filter((id) => id !== who)) : list;
    return { liked, likes: -1 };
  });
}

export async function demoView(storyId: string, authorId: string | null): Promise<void> {
  const who = await me();
  if (!who || who === authorId) return;
  change((state) => {
    const list = state.views[storyId] ?? [];
    if (!list.some((view) => view.id === who)) {
      state.views[storyId] = [{ id: who, at: new Date().toISOString() }, ...list];
    }
  });
}

export async function demoViewers(storyId: string): Promise<StoryViewerEntry[]> {
  const views = read().views[storyId] ?? [];
  if (views.length === 0) return [];
  const { data } = await api.from("users").select("*").in("id", views.map((view) => view.id));
  const people = (data ?? []) as User[];
  return views.flatMap((view) => {
    const person = people.find((row) => row.id === view.id);
    return person
      ? [{ id: person.id, prenom: person.prenom, pseudo: person.pseudo, avatar_color: person.avatar_color, seenAt: view.at }]
      : [];
  });
}

export async function demoPlace(storyId: string, input: PlaceStickerInput): Promise<PlacedSticker | null> {
  const sticker = (await fetchStickers()).find((row) => row.id === input.stickerId);
  if (!sticker) return null;
  return change((state) => {
    const list = state.stickers[storyId] ?? [];
    const placed: PlacedSticker = {
      id: crypto.randomUUID(),
      stickerId: sticker.id,
      kind: sticker.kind,
      glyph: sticker.glyph,
      name: sticker.name,
      fg: sticker.fg,
      bg: sticker.bg,
      x: input.x,
      y: input.y,
      scale: input.scale,
      rotation: input.rotation,
      z: list.length,
    };
    state.stickers[storyId] = [...list, placed];
    return placed;
  });
}

export async function demoMove(
  storyId: string,
  placedId: string,
  input: Omit<PlaceStickerInput, "stickerId">,
): Promise<PlacedSticker | null> {
  return change((state) => {
    const item = state.stickers[storyId]?.find((row) => row.id === placedId);
    return item ? Object.assign(item, input) : null;
  });
}

export async function demoRemove(storyId: string, placedId: string): Promise<void> {
  change((state) => {
    state.stickers[storyId] = (state.stickers[storyId] ?? []).filter((row) => row.id !== placedId);
  });
}

/** Écrit la réponse dans la conversation des deux personnes. */
export async function demoReply(
  me: { id: string; prenom: string },
  story: { id: string; author_id: string },
  message: { text?: string; stickerId?: string },
): Promise<{ error: string | null }> {
  const id = [me.id, story.author_id].sort().join("|");
  const now = new Date().toISOString();
  const text = message.text ?? "";
  const { data: known } = await api.from("conversations").select("id").eq("id", id).maybeSingle();
  if (!known) {
    await api
      .from("conversations")
      .insert({ id, participants: [me.id, story.author_id].sort(), last_message: "", last_message_at: now });
  }
  const { error } = await api.from("direct_messages").insert({
    id: crypto.randomUUID(),
    conversation_id: id,
    author_id: me.id,
    author_name: me.prenom,
    text,
    sticker_id: message.stickerId ?? null,
    story_id: story.id,
  });
  if (error) return { error: error.message };
  await api.from("conversations").update({ last_message: text || "Sticker", last_message_at: now }).eq("id", id);
  return { error: null };
}
