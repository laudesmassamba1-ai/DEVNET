/**
 * Agrégats de télémétrie — fonctions pures, testables sans navigateur.
 *
 * Le rapport répond à trois questions de développeur, dans cet ordre :
 *
 *  1. **Est-ce que ça tient ?** Erreurs par session, chargements lents,
 *     écrans où l'on s'arrête.
 *  2. **Est-ce que ça revient ?** Jours d'usage, retour à J+1 et J+7.
 *  3. **Où ça bloque ?** Clusters d'erreurs, clics répétés, impasses.
 *
 * Une règle : **ne jamais inventer un chiffre absent**. Un taux sans
 * dénominateur vaut `null`, pas `0` ; l'écran affiche alors « — ». Un zéro
 * présente comme une mesure est un mensonge de plus qu'un vide.
 */
import type { TelemetryEvent } from "./telemetry-schema";

const DAY_MS = 86_400_000;
const SERIES_DAYS = 14;
const RAGE_WINDOW_MS = 3_000;

export type TelemetryReport = {
  generatedAt: number;
  totals: {
    events: number;
    sessions: number;
    screens: number;
    actionCount: number;
    errorCount: number;
    activeDays: string[];
  };
  errorRate: number | null;
  /** Part des sessions sans aucune erreur : le « crash-free rate » du device. */
  crashFreeRate: number | null;
  avgSessionMs: number | null;
  series: { day: string; sessions: number; actions: number; errors: number }[];
  screens: { screen: string; views: number; share: number }[];
  actions: { label: string; count: number }[];
  crashes: { message: string; count: number; lastAt: number; screens: string[] }[];
  rageClicks: { label: string; screen: string; at: number; count: number }[];
  deadEnds: { screen: string; sessions: number }[];
  journey: { key: string; label: string; sessions: number; hint: string }[];
  returnRates: { d1: number | null; d7: number | null; base: number };
  loads: { at: number; load: number; ttfb: number; type: string }[];
};

export function dayKey(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

function shiftDay(day: string, offset: number): string {
  const start = Date.parse(`${day}T00:00:00.000Z`);
  return new Date(start + offset * DAY_MS).toISOString().slice(0, 10);
}

function actionLabel(event: TelemetryEvent): string {
  const label = event.props.label;
  if (typeof label === "string" && label) return label;
  const form = event.props.form;
  if (typeof form === "string" && form) return `envoi · ${form}`;
  return event.name;
}

function isAction(event: TelemetryEvent): boolean {
  return event.name === "ui.click" || event.name === "ui.submit";
}

/** Un clic rageur : trois appuis ou plus sur la même action en 3 secondes. */
function detectRageClicks(
  sessions: Map<string, TelemetryEvent[]>,
): TelemetryReport["rageClicks"] {
  const found: TelemetryReport["rageClicks"] = [];

  for (const events of sessions.values()) {
    const clicks = events
      .filter((event) => event.name === "ui.click")
      .sort((a, b) => a.at - b.at);
    const groups = new Map<string, TelemetryEvent[]>();
    for (const click of clicks) {
      const key = `${String(click.props.screen ?? click.screen)}|${String(click.props.label ?? "")}`;
      const group = groups.get(key);
      if (group) group.push(click);
      else groups.set(key, [click]);
    }
    for (const group of groups.values()) {
      for (const origin of group) {
        const count = group.filter(
          (click) => click.at >= origin.at && click.at <= origin.at + RAGE_WINDOW_MS,
        ).length;
        if (count >= 3) {
          found.push({
            label: String(origin.props.label ?? "action"),
            screen: String(origin.props.screen ?? origin.screen),
            at: origin.at,
            count,
          });
          break;
        }
      }
    }
  }

  return found.sort((a, b) => b.count - a.count).slice(0, 6);
}

export function buildTelemetryReport(
  events: TelemetryEvent[],
  now = Date.now(),
): TelemetryReport {
  const sessions = new Map<string, TelemetryEvent[]>();
  for (const event of events) {
    const bucket = sessions.get(event.session);
    if (bucket) bucket.push(event);
    else sessions.set(event.session, [event]);
  }

  const screens = new Map<string, number>();
  const actions = new Map<string, number>();
  const crashes = new Map<string, { count: number; lastAt: number; screens: Set<string> }>();
  const deadEnds = new Map<string, number>();
  const activeDays = new Set<string>();
  const sessionsByDay = new Map<string, Set<string>>();
  const actionsByDay = new Map<string, number>();
  const errorsByDay = new Map<string, number>();
  const loads: TelemetryReport["loads"] = [];

  let actionCount = 0;
  let errorCount = 0;
  let sessionsWithErrors = 0;

  for (const [session, list] of sessions) {
    const sorted = [...list].sort((a, b) => a.at - b.at);
    const seenScreens = new Set<string>();

    for (const event of sorted) {
      activeDays.add(dayKey(event.at));
      const day = dayKey(event.at);

      if (event.kind === "screen" || event.name === "screen.view") {
        const screen = String(event.props.screen ?? event.screen);
        seenScreens.add(screen);
        screens.set(screen, (screens.get(screen) ?? 0) + 1);
        const bucket = sessionsByDay.get(day) ?? new Set<string>();
        bucket.add(session);
        sessionsByDay.set(day, bucket);
      }

      if (isAction(event)) {
        actionCount += 1;
        const label = actionLabel(event);
        actions.set(label, (actions.get(label) ?? 0) + 1);
        actionsByDay.set(day, (actionsByDay.get(day) ?? 0) + 1);
      }

      if (event.kind === "error") {
        errorCount += 1;
        errorsByDay.set(day, (errorsByDay.get(day) ?? 0) + 1);
        const message = String(event.props.message ?? event.name).slice(0, 160);
        const cluster = crashes.get(message) ?? {
          count: 0,
          lastAt: 0,
          screens: new Set<string>(),
        };
        cluster.count += 1;
        cluster.lastAt = Math.max(cluster.lastAt, event.at);
        cluster.screens.add(event.screen);
        crashes.set(message, cluster);
      }

      if (event.kind === "performance" && typeof event.props.load === "number") {
        loads.push({
          at: event.at,
          load: event.props.load,
          ttfb: typeof event.props.ttfb === "number" ? event.props.ttfb : 0,
          type: String(event.props.type ?? "navigate"),
        });
      }
    }

    // Une impasse : la dernière chose vue est un écran, aucun geste après.
    const last = sorted[sorted.length - 1];
    if (last && (last.kind === "screen" || last.name === "screen.view")) {
      const screen = String(last.props.screen ?? last.screen);
      deadEnds.set(screen, (deadEnds.get(screen) ?? 0) + 1);
    }

    // Une session « sans plantage » est une session sans aucune erreur,
    // même si d'autres gestes y ont eu lieu.
    if (sorted.some((event) => event.kind === "error")) {
      sessionsWithErrors += 1;
    }
  }

  const days: string[] = [];
  for (let index = SERIES_DAYS - 1; index >= 0; index -= 1) {
    days.push(dayKey(now - index * DAY_MS));
  }
  const series = days.map((day) => ({
    day,
    sessions: sessionsByDay.get(day)?.size ?? 0,
    actions: actionsByDay.get(day) ?? 0,
    errors: errorsByDay.get(day) ?? 0,
  }));

  let durationTotal = 0;
  let durationCount = 0;
  for (const list of sessions.values()) {
    const sorted = [...list].sort((a, b) => a.at - b.at);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    if (!first || !last) continue;
    // Quatre heures : au-delà, l'onglet est resté ouvert, ce n'est pas
    // une session d'usage et la moyenne deviendrait un chiffre de veille.
    durationTotal += Math.min(last.at - first.at, 4 * 3_600_000);
    durationCount += 1;
  }

  const activeDayList = [...activeDays].sort();
  let returnBase = 0;
  let returnedNextDay = 0;
  let returnedAfterWeek = 0;
  for (let index = 0; index < activeDayList.length - 1; index += 1) {
    const day = activeDayList[index];
    returnBase += 1;
    if (activeDays.has(shiftDay(day, 1))) returnedNextDay += 1;
    if (activeDays.has(shiftDay(day, 7))) returnedAfterWeek += 1;
  }

  let exploration = 0;
  let interaction = 0;
  let contribution = 0;
  let returning = 0;
  const firstActiveDay = activeDayList[0] ?? dayKey(now);
  for (const list of sessions.values()) {
    const seenScreens = new Set(
      list
        .filter((event) => event.kind === "screen" || event.name === "screen.view")
        .map((event) => String(event.props.screen ?? event.screen)),
    );
    if (seenScreens.size >= 2) exploration += 1;
    const sessionActions = list.filter(isAction);
    if (sessionActions.length > 0) interaction += 1;
    if (
      sessionActions.some((event) =>
        /(publier|envoyer|commenter|répondre|créer|rejoindre|suivre)/i.test(
          actionLabel(event),
        ),
      )
    ) {
      contribution += 1;
    }
    const start = Math.min(...list.map((event) => event.at));
    if (dayKey(start) > firstActiveDay) returning += 1;
  }

  const totalViews = [...screens.values()].reduce((sum, value) => sum + value, 0);

  return {
    generatedAt: now,
    totals: {
      events: events.length,
      sessions: sessions.size,
      screens: screens.size,
      actionCount,
      errorCount,
      activeDays: activeDayList,
    },
    errorRate: sessions.size > 0 ? errorCount / sessions.size : null,
    crashFreeRate:
      sessions.size > 0 ? 1 - sessionsWithErrors / sessions.size : null,
    avgSessionMs: durationCount > 0 ? Math.round(durationTotal / durationCount) : null,
    series,
    screens: [...screens.entries()]
      .map(([screen, views]) => ({
        screen,
        views,
        share: totalViews > 0 ? views / totalViews : 0,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 10),
    actions: [...actions.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    crashes: [...crashes.entries()]
      .map(([message, cluster]) => ({
        message,
        count: cluster.count,
        lastAt: cluster.lastAt,
        screens: [...cluster.screens],
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    rageClicks: detectRageClicks(sessions),
    deadEnds: [...deadEnds.entries()]
      .map(([screen, count]) => ({ screen, sessions: count }))
      .sort((a, b) => b.sessions - a.sessions)
      .slice(0, 6),
    journey: [
      {
        key: "arrivee",
        label: "Arrivée",
        sessions: sessions.size,
        hint: "sessions ayant produit au moins un événement",
      },
      {
        key: "exploration",
        label: "Exploration",
        sessions: exploration,
        hint: "au moins deux écrans visités",
      },
      {
        key: "interaction",
        label: "Interaction",
        sessions: interaction,
        hint: "au moins un bouton ou un formulaire utilisé",
      },
      {
        key: "contribution",
        label: "Contribution",
        sessions: contribution,
        hint: "une action de publication, d'envoi ou de suivi",
      },
      {
        key: "retour",
        label: "Retour",
        sessions: returning,
        hint: "session ouverte après le premier jour d'usage",
      },
    ],
    returnRates: {
      d1: returnBase > 0 ? returnedNextDay / returnBase : null,
      d7: returnBase > 0 ? returnedAfterWeek / returnBase : null,
      base: returnBase,
    },
    loads: loads.sort((a, b) => b.load - a.load).slice(0, 5),
  };
}
