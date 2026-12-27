import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Fil — DevNet",
  description:
    "Les publications des membres de DevNet.",
};

export default function FeedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
