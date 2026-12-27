import Link from "next/link";
import type { Metadata } from "next";
import { PublicShell } from "@/components/flamme/PublicShell";

export const metadata: Metadata = {
  title: "Aide — DevNet",
  description: "Questions fréquentes et contacts pour utiliser DevNet.",
};

const FAQ: { theme: string; items: { q: string; a: string }[] }[] = [
  {
    theme: "Compte et connexion",
    items: [
      {
        q: "Comment créer un compte\u00a0?",
        a: "Depuis « S’inscrire », remplis tes informations, dont ta date de naissance, puis ton profil technique. Il faut avoir au moins 15 ans. Ta date de naissance n’est montrée à personne.",
      },
      {
        q: "J’ai oublié mon mot de passe.",
        a: "Depuis l’écran de connexion, clique sur « Mot de passe oublié ? », saisis ton email, puis suis le lien reçu pour choisir un nouveau mot de passe.",
      },
      {
        q: "Comment mieux protéger mon compte\u00a0?",
        a: "Dans Réglages, rubrique Sécurité. La double authentification demande un code de ton application à chaque connexion : garde les codes de secours, ils servent si tu perds ton téléphone. Une clé d’accès te connecte avec ton empreinte, ton visage ou le code de ton appareil. Tu y vois aussi les appareils connectés.",
      },
      {
        q: "Comment rendre mon compte privé\u00a0?",
        a: "Sur ton profil, onglet des réglages, active « Compte privé ». Tes publications ne sont alors lues que par tes abonnés, et tu acceptes ou refuses chaque nouvelle demande.",
      },
    ],
  },
  {
    theme: "Installer l’application (PWA)",
    items: [
      {
        q: "Comment installer DevNet sur Android\u00a0?",
        a: "Ouvre DevNet dans Chrome, puis menu ⋮ en haut à droite → « Installer l’application » (ou « Ajouter à l’écran d’accueil »). Une invite apparaît aussi dans l’app elle-même : appuie sur « Installer ». L’icône rejoint le tiroir d’applications et DevNet s’ouvre alors en plein écran, sans barre d’adresse.",
      },
      {
        q: "Comment installer la version Android en APK\u00a0?",
        a: "Télécharge le fichier sur https://devnet-brown.vercel.app/downloads/devnet.apk, puis ouvre-le. Android demande d’autoriser l’installation depuis ton navigateur ou ton gestionnaire de fichiers : accepte « Installer quand même » ou « Autoriser depuis cette source ». Si tu avais déjà l’ancienne version, celle-ci la remplace. Elle partage tout ton écran pendant un appel ou un direct, ce que Chrome ne sait pas faire sur un téléphone. Pour qu’elle sonne une fois fermée, active les notifications dans Réglages, puis retire DevNet de l’optimisation de batterie du téléphone.",
      },
      {
        q: "Comment installer DevNet sur iPhone ou iPad\u00a0?",
        a: "Safari ne connaît pas de bouton « Installer » : ouvre DevNet dans Safari, appuie sur Partager (le carré avec une flèche), puis « Sur l’écran d’accueil » et « Ajouter ». L’application s’ouvre ensuite en plein écran. Depuis Chrome ou Firefox sur iOS, passe d’abord par Safari : seul lui installe une application web.",
      },
      {
        q: "Pourquoi l’app installée n’a-t-elle pas de barre d’adresse\u00a0?",
        a: "C’est le mode autonome du manifeste : la fenêtre est celle de l’application, pas celle du navigateur. L’encoche et la barre d’accueil de l’iPhone sont prises en compte (marges de sécurité), et la barre d’état adopte la couleur de l’interface.",
      },
      {
        q: "Comment mettre à jour l’application installée\u00a0?",
        a: "Elle se met à jour toute seule ; une bannière « Mise à jour prête » s’affiche quand une nouvelle version est disponible.",
      },
    ],
  },
  {
    theme: "Publier et échanger",
    items: [
      {
        q: "Comment publier du code\u00a0?",
        a: "Dans le composeur du fil, active le bloc de code : un post avec du code rapporte plus de points.",
      },
      {
        q: "Comment programmer une publication\u00a0?",
        a: "Dans le composeur, choisis « Programmer ». Elle part quand un membre ouvre le fil après l’heure choisie, ou au passage quotidien : elle peut donc sortir un peu plus tard que prévu.",
      },
      {
        q: "Qui peut m’envoyer un message privé\u00a0?",
        a: "Les personnes que tu suis et qui te suivent aussi. Une candidature retenue ou un mentorat accepté ouvre aussi la conversation, sans se suivre. Tu peux être plus strict dans Réglages, « Protection ».",
      },
      {
        q: "Comment bloquer quelqu’un\u00a0?",
        a: "Depuis un profil, « Bloquer ». Un compte bloqué ne peut plus te suivre ni interagir avec toi, et ses contenus te sont masqués. Tu peux débloquer à tout moment depuis tes paramètres.",
      },
    ],
  },
  {
    theme: "Offres, hackathons et mentorat",
    items: [
      {
        q: "Qui lit ma candidature à une offre\u00a0?",
        a: "Toi et la personne qui a publié l’offre. Si elle te retient, vous pouvez vous écrire.",
      },
      {
        q: "Comment participer à un hackathon\u00a0?",
        a: "Ouvre Hackathons depuis Explorer, crée une équipe ou rejoins-en une qui a de la place, puis rends votre projet avant la fin. L’organisateur donne les trois premières places.",
      },
      {
        q: "Comment trouver un mentor\u00a0?",
        a: "Ouvre Mentorat depuis Explorer, choisis une personne et dis-lui ce que tu veux réussir. Si elle accepte, la conversation s’ouvre. Tu peux aussi te proposer comme mentor.",
      },
      {
        q: "Comment gagner des points\u00a0?",
        a: "En publiant, surtout avec du code, en participant aux salons et en recevant des j’aime. Le détail est écrit sous le classement.",
      },
    ],
  },
  {
    theme: "Notifications",
    items: [
      {
        q: "Comment recevoir moins de notifications\u00a0?",
        a: "Dans Réglages, rubrique Notifications, choisis pour chaque genre : alerte, sans alerte ou rien. Tu peux aussi fixer des heures calmes. Un appel sonne toujours.",
      },
      {
        q: "Comment couper une seule conversation\u00a0?",
        a: "Depuis le menu de la conversation ou du salon, mets-la en sourdine. Une conversation archivée revient quand un nouveau message arrive.",
      },
    ],
  },
  {
    theme: "Projets et exécution",
    items: [
      {
        q: "Le code s’exécute-t-il sur les serveurs de DevNet\u00a0?",
        a: "Non. L’exécution se fait dans ton navigateur : Python, JavaScript, TypeScript, C, C++, Ruby, PHP et SQL. Aucun code d’un membre ne tourne chez DevNet.",
      },
      {
        q: "Pourquoi certains langages ne s’exécutent pas\u00a0?",
        a: "L’exécution tient au navigateur et à WebAssembly. Les langages proposés ont un moteur qui tourne dans cette limite ; d’autres, comme Go, Rust, Julia ou Lean, demandent des chaînes d’outils trop lourdes pour le navigateur. Ils restent lisibles et colorés dans l’éditeur.",
      },
      {
        q: "Comment relier mon dépôt GitHub\u00a0?",
        a: "Depuis l’onglet GitHub d’un projet, connecte ton compte et importe le dépôt. La connexion est personnelle, le jeton n’est pas conservé en clair, et rien n’est envoyé vers GitHub sans une action explicite.",
      },
    ],
  },
  {
    theme: "Confidentialité et signalements",
    items: [
      {
        q: "Mes données de démonstration sont-elles réelles\u00a0?",
        a: "Non. En mode démonstration, profils et contenus sont fictifs et restent dans le stockage local de ton navigateur. Ils ne quittent pas ton appareil.",
      },
      {
        q: "Comment signaler un contenu\u00a0?",
        a: "Un bouton « Signaler » est disponible sur les profils et les publications. Les signalements concernant tes contenus apparaissent dans l’écran Modération.",
      },
      {
        q: "Comment exercer mes droits sur mes données\u00a0?",
        a: "Pour récupérer tes données, ouvre les réglages de ton profil, puis « Mes données ». Pour supprimer ton compte, passe par Réglages. Pour le reste, écris à l’adresse de contact ci-dessous. La politique de confidentialité détaille les données traitées et tes droits d’accès, de rectification et de suppression.",
      },
    ],
  },
];

export default function HelpPage() {
  return (
    <PublicShell>
      <article className="dn-prose">
        <h1>
          Aide
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-chalk-2">
          Si ta question n’est pas ici, écris-nous.
        </p>

        <div className="mt-9 space-y-9">
          {FAQ.map((group) => (
            <section key={group.theme}>
              <h2>{group.theme}</h2>
              <div className="mt-3 space-y-4">
                {group.items.map((item) => (
                  <div key={item.q} className="dn-prose__card">
                    <h3>{item.q}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-chalk-2">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <section className="mt-10">
          <h2>Nous contacter</h2>
          <p className="mt-2 text-sm leading-relaxed text-chalk-2">
            Pour toute question, un bug ou une demande sur tes données :{" "}
            <a href="mailto:kichub404@gmail.com" className="lk">kichub404@gmail.com</a>.
          </p>
          <p className="mt-3 text-sm text-chalk-3">
            Voir aussi l’<Link href="/a-propos" className="lk">à propos</Link>, les{" "}
            <Link href="/cgu" className="lk">conditions générales d’utilisation</Link>{" "}
            et la <Link href="/confidentialite" className="lk">politique de confidentialité</Link>.
          </p>
        </section>
      </article>
    </PublicShell>
  );
}
