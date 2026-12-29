import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shift180 — DevNet",
  description: "Ton parcours de progression : jours, cours et examens sur DevNet.",
};

export default function Shift180Layout({ children }: { children: React.ReactNode }) {
  return children;
}
