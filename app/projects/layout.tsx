import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Projets — DevNet",
  description:
    "Les projets des membres de DevNet.",
};

export default function ProjectsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
