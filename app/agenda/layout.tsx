import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Agenda — DevNet",
  description: "Les prochains événements de DevNet.",
};

export default function AgendaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
