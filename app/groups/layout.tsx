import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Groupes — DevNet",
  description: "Tes salons de discussion.",
};

export default function GroupsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
