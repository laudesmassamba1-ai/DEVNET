/** Stages, alternances, emplois et missions (migration 129). */
import { api, usingDemoData } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import type { UserLite } from "@/lib/types";

export const OFFER_KINDS = [
  { id: "stage", label: "Stage", tone: 2 },
  { id: "alternance", label: "Alternance", tone: 1 },
  { id: "emploi", label: "Emploi", tone: 4 },
  { id: "freelance", label: "Mission", tone: 5 },
] as const;
export type OfferKind = (typeof OFFER_KINDS)[number]["id"];
export const REMOTE = { sur_place: "Sur place", hybride: "Hybride", distance: "À distance" } as const;
export type Offer = {
  id: string; author_id: string; kind: OfferKind; title: string; company: string; place: string; remote: keyof typeof REMOTE; stack: string[];
  pay: string; description: string; apply_url: string | null; closes_at: string; closed_at: string | null; created_at: string; author: UserLite | null;
};
export type Application = { offer_id: string; user_id: string; note: string; state: "envoyee" | "retenue" | "refusee"; created_at: string; person?: UserLite | null };
export const STATES = { envoyee: "Envoyée", retenue: "Retenue", refusee: "Non retenue" } as const;

const COLUMNS = `*, author:users!job_offers_author_id_fkey(${AUTHOR_COLUMNS})`;
export const isOpen = (offer: Offer) => !offer.closed_at && Date.parse(offer.closes_at) > Date.now();
export const kindOf = (id: OfferKind) => OFFER_KINDS.find((one) => one.id === id)!;
export const whereOf = (offer: Offer) => (offer.place ? `${offer.place}, ${REMOTE[offer.remote].toLowerCase()}` : REMOTE[offer.remote]);

export async function fetchOffers(me: string): Promise<{ offers: Offer[]; applied: Application[]; error: string | null }> {
  if (usingDemoData()) return { offers: [], applied: [], error: null };
  const [offers, applied] = await Promise.all([
    api.from("job_offers").select(COLUMNS).order("created_at", { ascending: false }).limit(200),
    api.from("job_applications").select("offer_id, user_id, note, state, created_at").eq("user_id", me),
  ]);
  return { offers: (offers.data as Offer[] | null) ?? [], applied: (applied.data as Application[] | null) ?? [], error: offers.error?.message ?? null };
}
export async function fetchOffer(id: string): Promise<{ offer: Offer; applications: Application[] } | null> {
  const [offer, applications] = await Promise.all([
    api.from("job_offers").select(COLUMNS).eq("id", id).maybeSingle(),
    api.from("job_applications").select(`offer_id, user_id, note, state, created_at, person:users!job_applications_user_id_fkey(${AUTHOR_COLUMNS})`).eq("offer_id", id).order("created_at", { ascending: true }),
  ]);
  return offer.data ? { offer: offer.data as Offer, applications: (applications.data as Application[] | null) ?? [] } : null;
}
export type OfferValues = Pick<Offer, "kind" | "title" | "company" | "place" | "remote" | "stack" | "pay" | "description" | "apply_url"> & { days: number };

/** Ce qui manque encore, en une phrase. */
export function offerProblem(values: OfferValues): string | null {
  if (values.title.trim().length < 3) return "Donne un titre à l’offre.";
  if (!values.company.trim()) return "Indique qui recrute.";
  if (!values.place.trim() && values.remote !== "distance") return "Indique le lieu, ou choisis « À distance ».";
  if (values.description.trim().length < 20) return "Décris l’offre en quelques phrases.";
  if (values.apply_url && !/^https:\/\/\S+$/.test(values.apply_url)) return "Le lien doit commencer par https://";
  return null;
}
export async function saveOffer(me: string, id: string | null, values: OfferValues): Promise<{ id: string | null; error: string | null }> {
  const { days, ...rest } = values;
  const row = { ...rest, title: rest.title.trim(), company: rest.company.trim(), place: rest.place.trim(), pay: rest.pay.trim(), description: rest.description.trim(), apply_url: rest.apply_url || null };
  const { data, error } = id
    ? await api.from("job_offers").update(row).eq("id", id).select("id").single()
    : await api.from("job_offers").insert({ ...row, author_id: me, closes_at: new Date(Date.now() + days * 86_400_000).toISOString() }).select("id").single();
  return { id: (data as { id: string } | null)?.id ?? null, error: error?.message ?? null };
}
export async function closeOffer(id: string): Promise<string | null> {
  const { error } = await api.from("job_offers").update({ closed_at: new Date().toISOString() }).eq("id", id);
  return error?.message ?? null;
}
export async function applyTo(offer: string, me: string, note: string): Promise<string | null> {
  const { error } = await api.from("job_applications").insert({ offer_id: offer, user_id: me, note: note.trim() });
  return error?.message ?? null;
}
export async function withdraw(offer: string, me: string): Promise<string | null> {
  const { error } = await api.from("job_applications").delete().eq("offer_id", offer).eq("user_id", me);
  return error?.message ?? null;
}
export const answerApplication = (offer: string, user: string, keep: boolean) => call("answer_application", { p_offer: offer, p_user: user, p_keep: keep });
