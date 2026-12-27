"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar, Loading } from "@/components/Avatar";
import { FxFollow } from "@/components/flamme/FxFollow";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Logo } from "@/components/Logo";
import { useToast } from "@/components/Toast";
import { useSession } from "@/hooks/useSession";
import { ageProblem, MIN_AGE } from "@/lib/age";
import { api, usingDemoData } from "@/lib/api/client";
import { updateProfile } from "@/lib/api/profile";
import { post } from "@/lib/passkey";
import { fetchClosePeople, OPEN_TO } from "@/lib/profile-extras";
import { LANGAGES, type UserLite } from "@/lib/types";

type Step = "age" | "gouts" | "gens" | "mot";
const STARTS = [
  { title: "Je me présente", text: "Salut ! J'apprends " },
  { title: "Je pose une question", text: "Je bloque sur " },
  { title: "Je montre un projet", text: "Je construis " },
  { title: "Je partage une trouvaille", text: "J'ai découvert " },
];

/**
 * L'arrivée : quatre écrans courts, chacun utile tout de suite. L'âge n'est
 * demandé qu'à qui est entré par Google ou GitHub.
 */
export default function Welcome() {
  const router = useRouter();
  const toast = useToast();
  const { profile, session, loading, refresh } = useSession();
  const [step, setStep] = useState<Step | null>(null);
  const [birth, setBirth] = useState("");
  const [error, setError] = useState("");
  const [langs, setLangs] = useState<string[]>([]);
  const [open, setOpen] = useState<string[]>([]);
  const [city, setCity] = useState("");
  const [people, setPeople] = useState<(UserLite & { why: string })[] | null>(null);
  const [busy, setBusy] = useState(false);
  const leaving = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (!session) return router.replace("/login?next=/bienvenue");
    if (!profile || step || leaving.current) return;
    if (profile.welcomed_at) return router.replace("/feed");
    let alive = true;
    void (usingDemoData() ? Promise.resolve({ known: true }) : fetch("/api/account/birth", { cache: "no-store" }).then((res) => (res.ok ? res.json() : { known: true })).catch(() => ({ known: true })))
      .then((res: { known: boolean }) => {
        if (!alive) return;
        setLangs(profile.langages ?? []);
        setCity(profile.ville ?? "");
        setOpen(profile.open_to ?? []);
        setStep(res.known ? "gouts" : "age");
      });
    return () => {
      alive = false;
    };
  }, [loading, session, profile, step, router]);

  if (!profile || !step) return <Loading label="Préparation" />;
  const me = profile;

  async function saveAge() {
    const problem = ageProblem(birth);
    if (problem) {
      setError(problem);
      // Trop jeune : le compte ne s'utilise pas, la session se ferme.
      if (birth && /ans/.test(problem)) await api.auth.signOut();
      return;
    }
    setBusy(true);
    const res = await post("/api/account/birth", { date: birth });
    setBusy(false);
    if (res.error) return setError(res.error);
    setStep("gouts");
  }
  async function saveTastes() {
    setBusy(true);
    const { error: failed } = await updateProfile(me.id, { langages: langs, ville: city.trim(), open_to: open });
    setBusy(false);
    if (failed) return toast("Ça n'a pas été gardé, réessaie", "err");
    setStep("gens");
    void fetchClosePeople({ id: me.id, langages: langs, ville: city.trim() }).then(setPeople, () => setPeople([]));
  }
  async function finish(text?: string) {
    leaving.current = true;
    await updateProfile(me.id, { welcomed_at: new Date().toISOString() });
    void refresh();
    router.replace(text ? `/feed?compose=1&texte=${encodeURIComponent(text)}` : "/feed");
  }

  const steps: Step[] = step === "age" ? ["age", "gouts", "gens", "mot"] : ["gouts", "gens", "mot"];
  return (
    <main className="wlc">
      <header><Logo size={34} /><ol aria-label={`Étape ${steps.indexOf(step) + 1} sur ${steps.length}`}>{steps.map((one, i) => <li key={one} data-on={i <= steps.indexOf(step) || undefined} />)}</ol></header>
      <section key={step} className="casc">
        {step === "age" ? (
          <>
            <h1 className="disp">Ta date de naissance</h1>
            <p>DevNet est ouvert dès {MIN_AGE} ans. Personne d’autre ne voit cette date.</p>
            <input className="cx-in" type="date" aria-label="Date de naissance" value={birth} onChange={(e) => { setBirth(e.target.value); setError(""); }} />
            {error ? <p role="alert" className="ev-err">{error}</p> : null}
            <button type="button" className="ev-cta" disabled={busy || !birth} onClick={() => void saveAge()}>Continuer</button>
          </>
        ) : step === "gouts" ? (
          <>
            <h1 className="disp">Bienvenue, {me.prenom}</h1>
            <p>Choisis tes langages. Ton fil et les personnes proposées partent de là.</p>
            <div className="pck">
              {LANGAGES.map((lang) => (
                <button key={lang} type="button" aria-pressed={langs.includes(lang)} onClick={() => setLangs((prev) => (prev.includes(lang) ? prev.filter((one) => one !== lang) : [...prev, lang]))}>{lang}</button>
              ))}
            </div>
            <label className="wlc-l" htmlFor="ville">Ta ville (facultatif)</label>
            <input id="ville" className="cx-in" value={city} maxLength={60} autoComplete="address-level2" onChange={(e) => setCity(e.target.value)} />
            <span className="wlc-l" id="cherche">Tu cherches (facultatif)</span>
            <div className="pck" role="group" aria-labelledby="cherche">
              {OPEN_TO.map((one) => (
                <button key={one.id} type="button" aria-pressed={open.includes(one.id)} onClick={() => setOpen((prev) => (prev.includes(one.id) ? prev.filter((id) => id !== one.id) : [...prev, one.id]))}>{one.label}</button>
              ))}
            </div>
            <button type="button" className="ev-cta" disabled={busy} onClick={() => void saveTastes()}>Continuer</button>
          </>
        ) : step === "gens" ? (
          <>
            <h1 className="disp">Des gens à suivre</h1>
            <p>Leurs publications arrivent dans ton fil.</p>
            {people === null ? <p className="lvs-note" role="status">Recherche…</p> : null}
            {people?.length === 0 ? <p className="lvs-note">Personne à proposer pour l’instant. Tu trouveras des membres dans Explorer.</p> : null}
            <ul className="sec-l">
              {people?.map((one) => (
                <li key={one.id}>
                  <Avatar name={one.prenom} handle={one.pseudo} src={one.avatar_url} color={one.avatar_color} px={46} />
                  <span><b>{one.prenom}</b><small>{one.why || `@${one.pseudo}`}</small></span>
                  <FxFollow me={me.id} targetId={one.id} pseudo={one.pseudo} defaultFollowing={false} />
                </li>
              ))}
            </ul>
            <button type="button" className="ev-cta" onClick={() => setStep("mot")}>Continuer</button>
          </>
        ) : (
          <>
            <h1 className="disp">Ton premier mot</h1>
            <p>Choisis un début, tu finis la phrase juste après.</p>
            <ul className="wlc-s">
              {STARTS.map((one, i) => (
                <li key={one.title}><button type="button" data-tone={i + 1} onClick={() => void finish(one.text)}><b>{one.title}</b><span>« {one.text}… »</span><FxIcon name="chev" size={20} /></button></li>
              ))}
            </ul>
            <button type="button" className="ev-b" onClick={() => void finish()}>Aller au fil</button>
          </>
        )}
      </section>
      <footer><Link href="/aide">Aide</Link></footer>
    </main>
  );
}
