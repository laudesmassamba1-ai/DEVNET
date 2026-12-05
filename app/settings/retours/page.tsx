import { AppShell } from "@/components/AppShell";
import { FeedbackCenter } from "@/components/settings/FeedbackCenter";

export const metadata = {
  title: "Retours — DevNet",
  description:
    "Signaler un bug, proposer une idée ou poser une question sur DevNet, avec diagnostic facultatif.",
};

export default function FeedbackPage() {
  return (
    <AppShell title="Retours" path="~/settings/retours">
      <FeedbackCenter />
    </AppShell>
  );
}
