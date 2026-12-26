import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Agenda — DevNet",
  description: "Directs, ateliers, rencontres et hackathons de la communauté.",
};

export default function AgendaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
