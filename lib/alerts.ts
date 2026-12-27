/**
 * Ce que l'appareil fait quand un non-lu arrive : le chiffre sur l'icône, le
 * son, une vibration, et une bannière si la fenêtre n'est pas devant.
 */
import { isDesktop } from "@/lib/desktop";
import { showNotification, syncBadge } from "@/lib/device-notify";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sounds";

type Unread = { total: number; message: number };
let known: { user: string; unread: Unread } | null = null;

export function announce(user: string, next: Unread): void {
  const before = known?.user === user ? known.unread : null;
  known = { user, unread: next };
  void syncBadge(next.total);
  // La première lecture ne dit rien : ces non-lus étaient déjà là.
  if (!before || next.total <= before.total) return;
  const message = next.message > before.message;
  play(message ? "message" : "alerte");
  haptic(message ? "success" : "light");
  if (isDesktop() && !document.hasFocus()) {
    void showNotification({
      title: "DevNet",
      body: message ? "Tu as un nouveau message." : "Tu as une nouvelle notification.",
      url: message ? "/messages" : "/notifications",
      tag: message ? "message" : "alerte",
    });
  }
}
