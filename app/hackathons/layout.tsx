import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Hackathons — DevNet",
  description: "Hackathons et concours de code à venir ou en cours sur DevNet.",
};

export default function HackathonsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
