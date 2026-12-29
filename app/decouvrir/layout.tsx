import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Découvrir — DevNet",
  description: "Explore les langages, projets, communautés et sujets qui animent DevNet.",
};

export default function DecouvrirLayout({ children }: { children: React.ReactNode }) {
  return children;
}
