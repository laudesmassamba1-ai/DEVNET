import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Profil — DevNet",
  description:
    "Ton profil DevNet.",
};

export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
