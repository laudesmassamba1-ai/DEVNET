import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Signets — DevNet",
  description: "Les publications que tu as gardées pour plus tard.",
};

export default function BookmarksLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
