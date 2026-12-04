import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/**
 * La racine n’est pas une vitrine : c’est une porte.
 *
 * Un membre connecté va dans le fil ; un visiteur va directement à la
 * création de compte. La page de présentation vivait ici et retardait le
 * seul geste qui compte à la première ouverture. Elle n’est pas perdue :
 * `/a-propos` porte le discours, les pages publiques gardent leur pied de
 * page, et rien n’est indexé sur cette redirection.
 */
export const metadata: Metadata = {
  title: "Créer un compte — DevNet",
  description:
    "Rejoins DevNet : publie ce que tu construis, prouve ce que tu sais faire et rencontre les développeurs africains.",
  alternates: { canonical: "/register" },
  robots: { index: false, follow: false },
};

export default async function Home() {
  const store = await cookies();
  if (store.get("devnet_session")?.value) redirect("/feed");
  redirect("/register");
}
