import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Projets — DevNet",
  description:
    "Les dépôts de la communauté : découvre, filtre et rejoins un projet selon tes preuves.",
};

export default function ProjectsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
