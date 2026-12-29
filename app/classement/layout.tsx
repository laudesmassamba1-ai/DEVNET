import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Classement — DevNet",
  description: "Les membres les plus actifs de DevNet, par contribution et par progression.",
};

export default function ClassementLayout({ children }: { children: React.ReactNode }) {
  return children;
}
