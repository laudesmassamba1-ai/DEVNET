import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Annonces — DevNet",
  description: "Petites annonces, rendez-vous et nouvelles de la communauté DevNet.",
};

export default function AnnoncesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
