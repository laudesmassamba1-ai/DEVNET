import Link from "next/link";
import type { Metadata } from "next";
import { CookieSettingsButton } from "@/components/CookieConsent";
import { PublicShell } from "@/components/flamme/PublicShell";

export const metadata: Metadata = {
  title: "Politique de confidentialité — DevNet",
  description: "Quelles données DevNet traite, pourquoi, et comment exercer vos droits.",
};

const SECTIONS = [
  {
    title: "1. Éditeur et portée",
    text: "DevNet est un prototype présenté dans le cadre d’un hackathon. L’identité juridique et l’adresse postale de son éditeur ne sont pas encore définies. La présente politique décrit, aussi précisément que possible à ce stade, quelles données sont traitées et dans quel but. Elle sera complétée et datée avant toute exploitation durable du service.",
  },
  {
    title: "2. Quelles données nous traitons",
    text: "Données de compte : prénom, pseudo, adresse email, filière, niveau d’études, langages maîtrisés, ville et pays si vous les indiquez, avatar, bannière et type de compte (étudiant ou professionnel). Date de naissance : demandée à l’inscription pour vérifier l’âge minimum, elle n’est montrée à aucun autre membre. Sécurité : mot de passe sous forme d’empreinte, appareils connectés et, si vous les activez, secret de double authentification chiffré, empreintes des codes de secours et partie publique de vos clés d’accès. Votre empreinte digitale ou votre visage restent sur votre appareil. Contenus : publications, brouillons, sondages, commentaires, messages, statuts, projets, code, fichiers, réactions et signalements que vous créez. Activité : likes, votes aux sondages, abonnements, listes, signets, recherches gardées, progression, preuves et score calculés à partir de vos contenus. Travail et entraide : offres publiées, candidatures, demandes de mentorat, équipes et rendus de hackathon. Réglages : notifications, heures calmes, comptes bloqués ou masqués. Connexion GitHub : lorsque vous reliez un projet, l’identifiant du compte GitHub lié et une référence vers votre jeton d’accès.",
  },
  {
    title: "3. Qui voit quoi",
    text: "Votre profil et vos publications publiques sont visibles des autres membres. Une publication réservée à vos abonnés, ou à vous seul, ne l’est pas des autres. Si votre compte est privé, vos publications ne sont lues que par vos abonnés, et vous acceptez ou refusez chaque nouvelle demande. Une candidature à une offre n’est lue que par vous et la personne qui a publié l’offre ; une demande de mentorat, que par vous et le mentor. Une candidature retenue ou un mentorat accepté permet aux deux personnes de s’écrire. Les votes à un sondage sont comptés sans que les autres membres voient qui a voté. Vos listes sont privées tant que vous ne les rendez pas publiques. L’équipe de modération peut lire un contenu signalé.",
  },
  {
    title: "4. Pourquoi nous les traitons",
    text: "Ces données servent à fournir le service : authentifier votre compte, afficher vos contenus et ceux des personnes que vous suivez, faire fonctionner les messages, les projets, les offres, le mentorat et les hackathons, calculer votre progression et votre place au classement, vérifier l’âge minimum, et assurer la sécurité et la modération de la plateforme. Aucune donnée n’est utilisée pour de la publicité ciblée, et rien n’est vendu à des tiers.",
  },
  {
    title: "5. Où et comment elles sont conservées",
    text: "En mode connecté, les données sont stockées dans une base PostgreSQL hébergée par Supabase en Irlande, protégée par des règles d’accès au niveau des lignes et chiffrée en transit. En mode démonstration, lorsque le backend n’est pas joignable, les données sont fictives et enregistrées uniquement dans le stockage local de votre navigateur : elles ne quittent pas votre appareil. Le jeton GitHub n’est jamais conservé en clair ; la base n’en garde qu’une référence.",
  },
  {
    title: "6. Services tiers",
    text: "Le service s’appuie sur des prestataires tiers : Supabase pour la base de données, Vercel pour l’hébergement du site, Cloudflare pour les images et vidéos envoyées et pour le relais des appels et des directs, Neon, en Allemagne, pour les sauvegardes chiffrées, EmailJS pour l’email de mot de passe oublié, GIPHY pour la recherche de GIF, Google ou GitHub si vous les utilisez pour vous connecter, et le service de notifications de votre navigateur si vous les activez. L’exécution du code se fait dans votre navigateur ; le code que vous exécutez n’est pas envoyé à nos serveurs. Chacun de ces prestataires a sa propre politique de confidentialité.",
  },
  {
    title: "7. Durées de conservation",
    text: "Vos données de compte et vos contenus sont conservés tant que votre compte existe. Vous pouvez supprimer vos contenus depuis les fonctionnalités disponibles, et demander la suppression de votre compte depuis Réglages ou par email. L’équipe vérifie la demande avant de supprimer. Après une suppression, vos données peuvent rester dans des sauvegardes chiffrées pendant trois mois au plus.",
  },
  {
    title: "8. Vos droits",
    text: "Vous pouvez télécharger vos données à tout moment depuis les réglages de votre profil, rubrique « Mes données ». Le fichier contient votre compte, vos contenus, les messages que vous avez envoyés, vos candidatures, vos demandes de mentorat et vos réglages. Il ne contient ni vos secrets de connexion, ni les messages écrits par d’autres. Vous pouvez aussi faire rectifier ou supprimer vos données, et vous opposer à certains traitements : écrivez à l’adresse de contact ci-dessous. Une réponse vous sera apportée dans les meilleurs délais.",
  },
  {
    id: "cookies",
    title: "9. Stockage local et cookies",
    text: "L’application utilise le stockage du navigateur et des cookies techniques pour maintenir votre session, mémoriser le thème choisi et faire fonctionner le mode démonstration hors ligne. Ces éléments sont nécessaires au fonctionnement du service et ne servent pas au suivi publicitaire. Les préférences durables et la mesure d’audience anonyme sont facultatives : vous pouvez les accepter, les refuser ou les modifier à tout moment.",
  },
  {
    title: "10. Sécurité",
    text: "L’accès aux données est restreint par des règles appliquées à la base elle-même, et non seulement par l’interface. Malgré ces précautions, aucun service ne peut garantir une sécurité absolue : ne publiez jamais de secrets, de clés ou de données personnelles d’autrui.",
  },
  {
    title: "11. Mineurs",
    text: "Il faut avoir au moins 15 ans pour créer un compte. Si la loi de votre pays fixe un âge plus élevé pour consentir seul au traitement de vos données, demandez l’accord d’un responsable légal.",
  },
  {
    title: "12. Modifications",
    text: "Cette politique peut évoluer avec le service. La version publiée indique sa date. En cas de changement important, une information sera affichée sur la plateforme.",
  },
  {
    title: "13. Contact",
    text: "Pour toute question relative à vos données ou pour exercer vos droits, écrivez à kichub404@gmail.com.",
  },
];

export default function PrivacyPage() {
  return (
    <PublicShell>
      <article className="dn-prose">
        <h1>
          Politique de confidentialité
        </h1>
        <p className="mt-3 text-sm text-chalk-4">Version du 27 décembre 2026</p>
        <div className="mt-8 space-y-7">
          {SECTIONS.map((section) => (
            <section key={section.title} id={"id" in section ? section.id : undefined}>
              <h2>{section.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-chalk-2">{section.text}</p>
              {"id" in section && section.id === "cookies" && (
                <p className="mt-3 text-12 text-chalk-4">
                  <CookieSettingsButton className="text-signal" />
                </p>
              )}
            </section>
          ))}
        </div>
        <p className="mt-10 border-t border-line-2 pt-5 text-sm text-chalk-3">
          Les règles d’usage de la plateforme sont décrites dans les{" "}
          <Link href="/cgu" className="lk">conditions générales d’utilisation</Link>.
        </p>
        <p className="mt-5 border-t border-warn/50 pt-5 text-xs leading-relaxed text-chalk-4">
          DevNet est un prototype de hackathon. Cette politique est provisoire et ne
          remplace pas un avis juridique ; elle sera précisée et validée localement
          avant toute exploitation durable du service.
        </p>
      </article>
    </PublicShell>
  );
}
