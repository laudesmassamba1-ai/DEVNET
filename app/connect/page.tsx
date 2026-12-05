import type { Metadata } from "next";
import { ConnectApp } from "@/components/connect/ConnectApp";

export const metadata: Metadata = {
  title: "DevNet Connect — tour de contrôle",
  description:
    "Console d'administration unique : comptes, administrateurs, télémétrie, modération, système et audit.",
  robots: { index: false, follow: false },
};

export default function ConnectPage() {
  return <ConnectApp />;
}
