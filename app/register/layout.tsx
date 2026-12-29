import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Créer un compte — DevNet",
  description: "Rejoins le réseau des développeurs africains : publie, échange et progresse.",
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
