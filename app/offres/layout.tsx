import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Offres — DevNet",
  description: "Offres d'emploi, de stage et de mission partagées par la communauté DevNet.",
};

export default function OffresLayout({ children }: { children: React.ReactNode }) {
  return children;
}
