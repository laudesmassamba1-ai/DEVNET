import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "GitHub — DevNet",
  description: "Tes dépôts GitHub dans DevNet.",
};

export default function GithubLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
