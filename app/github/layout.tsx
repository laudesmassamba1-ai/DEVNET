import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "GitHub — DevNet",
  description: "Le lien entre tes dépôts GitHub et ton travail sur DevNet.",
};

export default function GithubLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
