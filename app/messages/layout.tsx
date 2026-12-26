import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Messages — DevNet",
  description: "Tes conversations privées et tes groupes sur DevNet.",
};

export default function MessagesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
