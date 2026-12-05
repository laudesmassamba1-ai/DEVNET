import { AppShell } from "@/components/AppShell";
import { DeveloperConsole } from "@/components/DeveloperConsole";

export const metadata = {
  title: "Console développeur — DevNet",
  description:
    "Mesures d'usage, erreurs, frictions, parcours et retours pour améliorer DevNet.",
};

export default function DeveloperConsolePage() {
  return (
    <AppShell title="Console développeur" path="~/settings/developpeur" wide>
      <DeveloperConsole />
    </AppShell>
  );
}
