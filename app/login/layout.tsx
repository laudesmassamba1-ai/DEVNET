import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Connexion — DevNet",
  description: "Connecte-toi à DevNet pour retrouver ton fil, tes projets et tes messages.",
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
