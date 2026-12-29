import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mentorat — DevNet",
  description: "Trouve un mentor ou propose ton aide aux développeurs de DevNet.",
};

export default function MentoratLayout({ children }: { children: React.ReactNode }) {
  return children;
}
