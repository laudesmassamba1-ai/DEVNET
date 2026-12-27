import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { PublicShell } from "@/components/flamme/PublicShell";

export const metadata: Metadata = {
  title: "À propos — DevNet",
  description: "Présentation, fonctionnalités et fonctionnement de DevNet.",
};

const FEATURES = [
  {
    title: "Fil et stories",
    text: "Publie du texte ou du code. Les stories restent visibles 24 heures.",
  },
  {
    title: "Communautés",
    text: "Rejoins une communauté ou crée la tienne.",
  },
  {
    title: "Groupes et canaux",
    text: "Discute à plusieurs, avec un canal par sujet.",
  },
  {
    title: "Messages privés",
    text: "Écris à un membre, envoie une photo, une note vocale ou un sticker.",
  },
  {
    title: "Projets et dépôt",
    text: "Travaille à plusieurs sur le même code, avec un vrai dépôt git.",
  },
  {
    title: "IDE dans le navigateur",
    text: "Écris et lance du code dans huit langages, même sans connexion.",
  },
  {
    title: "GitHub",
    text: "Relie un projet à ton dépôt GitHub et synchronise tes commits.",
  },
  {
    title: "Progression et score",
    text: "Des défis chaque jour, et une note indicative sur la qualité de ton code.",
  },
  {
    title: "Recherche et signets",
    text: "Cherche un membre ou une publication, et enregistre celles que tu veux relire.",
  },
];

export default function AboutPage() {
  return (
    <PublicShell>
      <article className="dn-prose">
        <h1>
          À propos de DevNet
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-chalk-2">
          DevNet est un réseau social pour les étudiants et les professionnels
          du numérique en Afrique. On y publie, on y apprend et on y travaille
          sur des projets de code.
        </p>

        {/*
            La page d'entrée du produit n'avait aucun pixel d'image : six
            cartes de texte sur ce que fait l'éditeur, le fil et la preuve,
            sans jamais les montrer. Les deux captures existent dans
            `public/screenshots` et n'étaient chargées nulle part. Une image
            par argument vaut mieux qu'un paragraphe de plus — et ici elle
            est réelle, pas illustrée.
        */}
        <figure className="mt-10">
          {/* Capture locale statique : `next/image` sert les formats
              modernes et la taille juste, sans service externe. */}
          <Image
            src="/screenshots/desktop.png"
            width={1280}
            height={720}
            loading="eager"
            className="h-auto w-full rounded-(--radius-card) border border-line-2 bg-surface"
            alt="L’éditeur de DevNet ouvert sur un projet : arborescence des fichiers à gauche, code au centre, sortie de l’exécution sous l’éditeur."
          />
          <figcaption className="mt-2 text-13 text-chalk-3">
            L’éditeur de code. Les programmes s’exécutent dans ton navigateur.
          </figcaption>
        </figure>

        <section className="mt-10 grid gap-3 sm:grid-cols-2" aria-label="Fonctionnalités">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="dn-prose__card">
              <h2>{feature.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-chalk-2">{feature.text}</p>
            </div>
          ))}
        </section>

        <section className="mt-10">
          <h2>Étudiant ou professionnel</h2>
          <p className="mt-2 text-sm leading-relaxed text-chalk-2">
            Avec un compte étudiant, tu peux publier, commenter et rejoindre des
            groupes. Avec un compte professionnel, tu peux aussi être trouvé par
            les recruteurs et demander le badge vérifié. Un étudiant ne peut pas
            écrire en premier à un professionnel.
          </p>
        </section>

        <figure className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-start">
          <Image
            src="/screenshots/mobile.png"
            width={780}
            height={1687}
            loading="lazy"
            className="h-auto w-40 shrink-0 self-start rounded-(--radius-card) border border-line-2 bg-surface sm:w-48"
            alt="Le fil de DevNet sur téléphone, une publication de code avec son bloc d’exécution et ses réponses."
          />
          <figcaption className="min-w-0 flex-1">
            <span className="block font-display text-xl font-bold text-chalk">
              Sur téléphone
            </span>
            <span className="mt-2 block text-sm leading-relaxed text-chalk-2">
              Tu peux installer DevNet sur ton téléphone. Si la connexion coupe, tu
              peux relire les pages déjà ouvertes et lancer du code.
            </span>
          </figcaption>
        </figure>

        <section className="mt-8">
          <h2>Projets et code</h2>
          <p className="mt-2 text-sm leading-relaxed text-chalk-2">
            Chaque projet est un dépôt git, avec ses branches, ses commits et ses
            demandes de fusion. Si deux personnes modifient le même fichier,
            DevNet les prévient au lieu de fusionner tout seul.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-chalk-2">
            Tu peux lancer du Python, du JavaScript, du TypeScript, du C, du C++,
            du Ruby, du PHP et du SQL. Les programmes s’exécutent dans ton
            navigateur. Rien n’est envoyé sur nos serveurs.
          </p>
        </section>

        <section className="mt-8">
          <h2>GitHub</h2>
          <p className="mt-2 text-sm leading-relaxed text-chalk-2">
            Tu peux importer un dépôt GitHub dans un projet et synchroniser tes
            commits. Chacun utilise son propre compte GitHub, et rien n’est envoyé
            sur GitHub sans ton accord.
          </p>
        </section>

        <section className="mt-8">
          <h2>Le score</h2>
          <p className="mt-2 text-sm leading-relaxed text-chalk-2">
            Chaque projet reçoit une note calculée à partir de son code : la
            complexité, le README, la licence, les tests. Elle est donnée à titre
            indicatif.
          </p>
        </section>

        <section className="mt-8">
          <h2>Version de démonstration</h2>
          <p className="mt-2 text-sm leading-relaxed text-chalk-2">
            Dans la version de démonstration, les membres et leurs publications sont
            fictifs. Ne publie pas de mot de passe ni d’informations personnelles.
          </p>
        </section>

        <p className="mt-8 text-sm text-chalk-3">
          Les règles d’utilisation sont présentées dans les{" "}
          <Link href="/cgu" className="lk">conditions générales d’utilisation</Link>.
        </p>
        <p className="mt-5 text-sm text-chalk-3">
          Contact : <a href="mailto:kichub404@gmail.com" className="lk">kichub404@gmail.com</a>
        </p>
        <p className="mt-5 text-xs text-chalk-4">
          DevNet est un prototype créé pour un hackathon. Les stickers animés viennent de Noto Animated Emoji (Google, licence CC BY 4.0) et ont été redimensionnés.
        </p>
      </article>
    </PublicShell>
  );
}
