import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Communautés — DevNet",
  description: "Les communautés de DevNet.",
};

export default function CommunitiesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
