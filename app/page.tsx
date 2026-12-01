import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LandingActions } from "@/components/LandingActions";
import { LandingAutoEnter } from "@/components/LandingAutoEnter";
import { Logo } from "@/components/Logo";
import { PublicFooter } from "@/components/PublicFooter";

export const metadata: Metadata = {
  title: "DevNet — Le réseau des développeurs africains",
  description:
    "Publie ce que tu construis, prouve ce que tu sais faire et rencontre les étudiants et professionnels du numérique en Afrique.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "DevNet — Le réseau des développeurs africains",
    description:
      "Un fil pour montrer ton travail, des preuves pour le rendre vérifiable, des projets pour rencontrer ceux qui construisent la même chose.",
    type: "website",
    locale: "fr_FR",
  },
};

const GESTURES = [
  {
    number: "01",
    title: "Montre ce que tu construis",
    text: "Publications, blocs de code, photos, articles et aperçus de liens. Le fil garde le travail au premier plan, pas les déclarations.",
    detail: "fil · code · médias · citations",
  },
  {
    number: "02",
    title: "Rends tes preuves vérifiables",
    text: "Relie un projet, un dépôt GitHub ou une exécution à ton profil. Le score ne récompense pas les promesses : il suit ce qui a été fait.",
    detail: "projets · preuves · score · progression",
  },
  {
    number: "03",
    title: "Rencontre les bonnes personnes",
    text: "Groupes, communautés et messages privés. On y parle de code, de projets et de ce qui se passe après le hackathon.",
    detail: "groupes · communautés · messages",
  },
] as const;

const AUDIENCES = [
  {
    label: "Étudiant",
    title: "Sortir du cours, entrer dans le réel",
    text: "Publie tes premiers projets, demande une relecture, rejoins un groupe de ta filière. Ton profil garde la trace de ce que tu as appris en construisant.",
    action: "Créer un profil étudiant",
  },
  {
    label: "Professionnel",
    title: "Transmettre, recruter, construire",
    text: "Montre ce que tu sais faire sans CV interminable. Répare un projet, accompagne une équipe, ou trouve quelqu'un dont le code parle déjà pour lui.",
    action: "Rejoindre le réseau",
  },
] as const;

export default async function LandingPage() {
  /* Un membre connecté n'a pas d'écran intermédiaire : la racine le mène
     directement dans le fil. La page d'accueil reste pour les visiteurs
     non connectés (c'est elle qui est indexée et partagée). */
  const store = await cookies();
  if (store.get("devnet_session")?.value) redirect("/feed");

  return (
    <main className="min-h-dvh bg-page text-chalk">
      <LandingAutoEnter />
      <header className="sticky top-0 z-(--z-sticky) border-b border-line-2 glass-strong">
        <div className="mx-auto flex h-(--h-topbar) max-w-7xl items-center gap-3 px-5">
          <Link
            href="/"
            className="inline-flex min-h-(--h-tap) items-center gap-2.5 rounded-(--radius-chip) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            aria-label="DevNet, accueil"
          >
            <Logo size={26} />
            <span className="font-display text-lg font-bold tracking-[-0.04em]">
              DevNet<span className="text-signal">.</span>
            </span>
          </Link>

          <nav
            aria-label="Découvrir DevNet"
            className="ml-auto hidden items-center gap-6 font-mono text-12 text-chalk-3 md:flex"
          >
            <a href="#gestes" className="inline-flex min-h-(--h-tap) items-center hover:text-chalk transition-colors duration-(--d-fast)">
              Le réseau
            </a>
            <a href="#public" className="inline-flex min-h-(--h-tap) items-center hover:text-chalk transition-colors duration-(--d-fast)">
              Pour qui
            </a>
            <Link href="/decouvrir" className="inline-flex min-h-(--h-tap) items-center hover:text-chalk transition-colors duration-(--d-fast)">
              Explorer
            </Link>
          </nav>

          <div className="ml-auto md:ml-0">
            <LandingActions compact />
          </div>
        </div>
      </header>

      <section className="relative border-b border-line-2 pt-14 pb-20 sm:pt-20 sm:pb-28 px-5">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-12 px-5 sm:px-0 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-16">
            <div>
              <p className="font-mono text-12 text-chalk-4 uppercase tracking-widest">
                réseau des développeurs africains
              </p>
              <h1 className="mt-4 max-w-[42ch] font-display text-4xl font-bold leading-[1.02] tracking-[-0.035em] sm:text-5xl lg:text-6xl">
                Publie ce que tu construis.<br />
                Prouve ce que tu sais faire.
              </h1>
              <p className="mt-6 max-w-[48ch] text-15 leading-relaxed text-chalk-2">
                DevNet relie les étudiants et les professionnels du numérique en
                Afrique. Un fil pour montrer ton travail, des preuves pour le
                rendre vérifiable, des projets pour rencontrer ceux qui
                construisent la même chose.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <LandingActions />
              </div>

              <p className="mt-6 font-mono text-12 text-chalk-4">
                Gratuit · pas de publicité · pas de chiffres inventés
              </p>
            </div>

            <div className="relative hidden lg:block">
              <div className="rounded-(--radius-card) border border-line-2 bg-surface shadow-sh-2">
                <div className="flex items-center gap-2 border-b border-line-2 px-3 py-2">
                  <span aria-hidden className="size-2 rounded-full bg-danger/70" />
                  <span aria-hidden className="size-2 rounded-full bg-warn/70" />
                  <span aria-hidden className="size-2 rounded-full bg-phosphor/70" />
                  <span className="ml-2 font-mono text-12 text-chalk-4">
                    ~/devnet/fil
                  </span>
                  <span className="ml-auto rounded-(--radius-chip) border border-line-2 px-1.5 py-0.5 font-mono text-12 text-chalk-4">
                    aperçu
                  </span>
                </div>

                <div className="space-y-4 p-4 sm:p-5">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden
                      className="flex size-9 items-center justify-center rounded-full bg-signal/15 font-mono text-13 font-bold text-signal"
                    >
                      AK
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-13 font-bold text-chalk">
                        Awa K. <span className="font-mono text-12 font-normal text-chalk-4">@awa</span>
                      </p>
                      <p className="font-mono text-12 text-chalk-4">
                        étudiante · Dakar · il y a 4 min
                      </p>
                    </div>
                  </div>

                  <p className="text-13 leading-relaxed text-chalk-2">
                    Premier rendu du tableau de bord pour le projet de fin
                    d&apos;année. Le graphe se met à jour sans recharger la page.
                  </p>

                  <div className="overflow-hidden rounded-(--radius-input) border border-line-2 bg-page">
                    <div className="flex items-center justify-between border-b border-line-2 px-3 py-1.5">
                      <span className="font-mono text-12 text-chalk-4">dashboard.tsx</span>
                      <span className="font-mono text-12 text-phosphor">exécuté</span>
                    </div>
                    <pre className="overflow-x-auto px-3 py-3 font-mono text-12 leading-relaxed text-chalk-2">
                      <code>{`const stats = useLiveQuery(
  () => getWeeklyCommits(teamId)
);`}</code>
                    </pre>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-(--radius-chip) border border-line-2 px-2 py-1 font-mono text-12 text-chalk-3">
                      <span aria-hidden className="size-1.5 rounded-full bg-phosphor" />
                      preuve liée
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-(--radius-chip) border border-line-2 px-2 py-1 font-mono text-12 text-chalk-3">
                      projet · campus-map
                    </span>
                    <span className="ml-auto font-mono text-12 text-chalk-4 tnum">
                      128 commits
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-(--radius-card) border border-line-2 bg-surface px-4 py-3">
                  <div>
                    <p className="font-mono text-12 text-chalk-4">profil · preuves</p>
                    <p className="mt-0.5 text-13 font-semibold text-chalk">
                      Un parcours qui se lit dans le code
                    </p>
                  </div>
                  <span className="font-mono text-12 text-phosphor">vérifiable</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="gestes" className="border-b border-line-2 py-14 sm:py-20 px-5">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-prose">
            <p className="font-mono text-12 text-chalk-4 uppercase tracking-widest">
              trois gestes
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
              Un réseau qui se juge sur ce qui est fait.
            </h2>
            <p className="mt-4 max-w-[52ch] text-13 leading-relaxed text-chalk-3">
              Pas de fil d&apos;actualité qui récompense la présence. Pas de
              profil qui promet sans preuve. Chaque geste laisse une trace
              utile à quelqu&apos;un d&apos;autre.
            </p>
          </div>

          <div className="mt-10 divide-y divide-line-2 border-y border-line-2">
            {GESTURES.map((gesture) => (
              <article
                key={gesture.number}
                className="grid gap-4 py-8 sm:grid-cols-[4rem_1fr_auto] sm:items-start sm:gap-8"
              >
                <span className="font-mono text-13 font-bold text-signal tnum">
                  {gesture.number}
                </span>
                <div>
                  <h3 className="font-display text-xl font-bold text-chalk">
                    {gesture.title}
                  </h3>
                  <p className="mt-2 max-w-[52ch] text-13 leading-relaxed text-chalk-2">
                    {gesture.text}
                  </p>
                </div>
                <p className="font-mono text-12 text-chalk-4 sm:text-right">
                  {gesture.detail}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="public" className="border-b border-line-2 py-14 sm:py-20 px-5">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-8 px-5 sm:px-0 lg:grid-cols-2 lg:gap-12">
            <div>
              <p className="font-mono text-12 text-chalk-4 uppercase tracking-widest">
                pour qui
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
                Deux entrées, le même établi.
              </h2>
              <p className="mt-4 max-w-[52ch] text-13 leading-relaxed text-chalk-3">
                Que tu sois en train d&apos;apprendre ou de transmettre, le
                profil ne change pas de nature : il montre ce que tu construis,
                comment tu le construis, et avec qui.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {AUDIENCES.map((audience) => (
                <article
                  key={audience.label}
                  className="rounded-(--radius-card) border border-line-2 bg-surface p-5 hover:border-signal transition-colors duration-(--d-fast)"
                >
                  <p className="font-mono text-12 text-signal uppercase tracking-widest">
                    {audience.label}
                  </p>
                  <h3 className="mt-2 font-display text-lg font-bold text-chalk">
                    {audience.title}
                  </h3>
                  <p className="mt-3 text-13 leading-relaxed text-chalk-2">
                    {audience.text}
                  </p>
                  <Link
                    href="/register"
                    className="mt-4 inline-flex min-h-(--h-tap) items-center justify-center gap-1.5 rounded-(--radius-input) border border-signal bg-signal px-4 font-mono text-12 font-bold text-void shadow-sh-1 hover:shadow-sh-2 active:scale-[0.97] transition-all duration-(--d-fast)"
                  >
                    {audience.action}
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-line-2 py-14 sm:py-20 px-5">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 px-5 sm:px-0">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-[-0.03em]">
                Ton prochain projet mérite mieux qu&apos;un dossier.
              </h2>
              <p className="mt-3 max-w-[48ch] text-13 leading-relaxed text-chalk-3">
                Crée ton compte, publie une première preuve, et laisse le
                travail parler.
              </p>
            </div>
            <div className="shrink-0">
              <LandingActions primaryOnly />
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />
    </main>
  );
}
