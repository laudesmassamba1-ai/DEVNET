/**
 * Réveiller les appareils quand un appel sonne.
 *
 * Un appel n'est pas une activité de fil : si le téléphone reste dans la
 * poche, la seule chose qui peut encore le faire sonner est une notification
 * poussée par le service de push. Le client, lui, ne sonde les appels que
 * lorsque l'application est visible — c'est volontaire, une boucle en
 * arrière-plan coûterait de la batterie pour rien.
 *
 * Le payload ne contient aucun média : il dit qui appelle, de quel type
 * d'appel il s'agit, et quelle route ouvrir. Le service worker en fait une
 * bannière qui reste à l'écran et vibre plus longtemps qu'un message.
 *
 * L'envoi ne doit jamais retarder la réponse au lanceur de l'appel : la
 * route le confie à `after()`. Un push raté laisse simplement la sonnerie
 * visuelle de l'application, jamais un appel qui n'a pas démarré.
 */
import type { CallSession } from "@/lib/calls/types";
import { sendPushToUsers } from "./web-push";

export async function dispatchCallPush(call: CallSession): Promise<void> {
  const recipients = call.participants
    .filter((participant) => participant.userId !== call.createdBy && participant.state === "invited")
    .map((participant) => participant.userId);
  if (recipients.length === 0) return;

  const caller = call.participants.find((participant) => participant.userId === call.createdBy);
  const who = caller?.name || caller?.pseudo || "Quelqu'un";

  // Un appel direct s'ouvre dans les messages ; un appel de groupe dans son
  // groupe. La coquille d'appel est globale : la route n'est qu'un point
  // d'entrée, l'écran entrant s'affiche ensuite de lui-même.
  const url =
    call.scope === "group"
      ? `/groups/${call.contextId}?call=${call.id}`
      : call.scope === "prive"
        ? `/messages?c=${encodeURIComponent(call.contextId)}&call=${call.id}`
        : `/messages?call=${call.id}`;

  try {
    await sendPushToUsers(recipients, {
      title: call.scope !== "direct" ? `${who} · ${call.title || "Appel de groupe"}` : who,
      body: call.kind === "video" ? "Appel vidéo entrant" : "Appel audio entrant",
      url,
      tag: `call-${call.id}`,
      kind: "call",
      callId: call.id,
    });
  } catch (error) {
    console.error(
      "[push] appel non poussé",
      error instanceof Error ? error.message : String(error),
    );
  }
}
