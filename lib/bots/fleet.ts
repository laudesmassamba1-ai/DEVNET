/**
 * Flotte de bots de DevNet.
 *
 * Trois mandats distincts, un seul principe : **observer, prouver, escalader**.
 * Aucun bot ne bannit, ne supprime un compte ni ne classe un signalement à la
 * place d'un humain. La seule écriture automatique est l'escalade de priorité
 * d'un dossier déjà ouvert, journalisée dans le dossier.
 *
 * Les bots ne sont pas un modèle de langage qui lirait chaque message : ce
 * serait cher, lent et impossible à expliquer en recours. Ce sont des règles
 * mesurables, exécutées à intervalle régulier, dont chaque constat porte une
 * preuve. C'est la même philosophie que `lib/ai/sentinels.ts`, dont Atlas
 * réutilise les vérifications.
 */
import { runSentinels, type SentinelFinding } from "@/lib/ai/sentinels";
import { readOverview, readTelemetry } from "@/lib/api/v1-data";
import { recordSecurityEvent } from "@/lib/security/events";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export type BotId = "atlas" | "argus" | "pulse";

export type BotFinding = {
  bot: BotId;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  evidence?: Record<string, unknown>;
  action?: string;
};

export type BotRun = {
  id: string | null;
  persisted: boolean;
  trigger: "manual" | "cron";
  status: "ok" | "warning" | "critical" | "failed";
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  findings: BotFinding[];
  critical: number;
  summary: Record<string, unknown>;
};

export const BOT_ROSTER: {
  id: BotId;
  name: string;
  role: string;
  mandate: string;
  cadence: string;
  autonomy: string;
}[] = [
  {
    id: "atlas",
    name: "Atlas",
    role: "Infrastructure & sécurité",
    mandate:
      "Base active et secours, sauvegardes, force brute, raids de messages, files saturées.",
    cadence: "toutes les heures",
    autonomy: "ouvre des incidents, ne sanctionne pas",
  },
  {
    id: "argus",
    name: "Argus",
    role: "Modération",
    mandate:
      "Dossiers urgents, signalements sans réponse, comptes qui signalent en série, dossiers sous-estimés.",
    cadence: "toutes les heures",
    autonomy: "escalade la priorité d'un dossier, ne décide pas",
  },
  {
    id: "pulse",
    name: "Pulse",
    role: "Produit & fiabilité",
    mandate:
      "Taux d'erreur, sessions sans erreur, volume de télémétrie, tendance des inscriptions.",
    cadence: "toutes les heures",
    autonomy: "alerte, n'écrit jamais dans le produit",
  },
];

function severityOf(findings: BotFinding[]): BotRun["status"] {
  if (findings.some((finding) => finding.severity === "critical")) return "critical";
  if (findings.length > 0) return "warning";
  return "ok";
}

function fromSentinel(finding: SentinelFinding): BotFinding {
  return {
    bot: "atlas",
    severity: finding.severity,
    title: finding.title,
    detail: finding.detail,
    evidence: { check: finding.check, count: finding.count ?? null },
    action:
      finding.severity === "critical"
        ? "incident de sécurité ouvert"
        : "à relire dans la console",
  };
}

async function runAtlas(): Promise<{ findings: BotFinding[]; summary: Record<string, unknown> }> {
  try {
    const report = await runSentinels();
    const findings = report.findings.map(fromSentinel);
    // Auto-surveillance : un bot qui ne tourne plus ne peut plus alerter.
    // On mesure le silence, pas la présence, pour ne pas crier au premier tour.
    // Le tour est quotidien (forfait Vercel Hobby : un cron par jour au plus) :
    // le silence n'est alarmant qu'au-delà d'un jour et demi.
    let lastRunHours: number | null = null;
    try {
      const heartbeat = await getPostgresPool().query<{ hours: number | null }>(
        `select extract(epoch from now() - max(started_at)) / 3600 as hours
           from public.bot_runs`,
      );
      const hours = heartbeat.rows[0]?.hours;
      lastRunHours = hours === null || hours === undefined ? null : Number(hours);
      if (lastRunHours !== null && lastRunHours > 36) {
        findings.push({
          bot: "atlas",
          severity: "warning",
          title: "La flotte ne tourne plus",
          detail: `Aucun tour enregistré depuis ${Math.round(lastRunHours)} h. Le cron quotidien est peut-être arrêté.`,
          evidence: { last_run_hours: Math.round(lastRunHours) },
          action: "vérifier le cron quotidien /api/cron/bots et le secret CRON_SECRET",
        });
      }
    } catch {
      // Table absente : l'historique n'est pas encore configuré, pas d'alerte.
    }
    return {
      findings,
      summary: {
        scanned: report.scanned,
        sentinelFindings: report.findings.length,
        durationMs: report.durationMs,
        lastRunHours,
      },
    };
  } catch (error) {
    return {
      findings: [
        {
          bot: "atlas",
          severity: "critical",
          title: "La sentinelle n'a pas pu s'exécuter",
          detail: error instanceof Error ? error.message : "erreur inconnue",
          action: "vérifier la base et les journaux",
        },
      ],
      summary: { error: true },
    };
  }
}

async function runArgus(): Promise<{ findings: BotFinding[]; summary: Record<string, unknown> }> {
  try {
    const pool = getPostgresPool();
    const [queues, stale, reporters, watchlist, raid] = await Promise.all([
      pool.query<{
        open_reports: number;
        oldest_hours: number | null;
        urgent_cases: number;
        unassigned: number;
      }>(`
        select
          (select count(*)::int from public.reports where status = 'open') as open_reports,
          (select extract(epoch from now() - min(created_at)) / 3600
             from public.reports where status = 'open')::float as oldest_hours,
          (select count(*)::int from public.moderation_cases
            where priority = 'urgent' and status in ('open', 'triaged', 'investigating')) as urgent_cases,
          (select count(*)::int from public.moderation_cases
            where assigned_to is null and status in ('open', 'triaged', 'investigating')
              and created_at < now() - interval '24 hours') as unassigned
      `),
      pool.query<{ id: string; reporters: number; priority: string }>(`
        select c.id::text as id, c.priority,
               (select count(distinct r.reporter_id)::int from public.reports r
                 where r.case_id = c.id and r.status = 'open') as reporters
          from public.moderation_cases c
         where c.status in ('open', 'triaged')
           and c.priority in ('low', 'normal')
         order by reporters desc, c.created_at asc
         limit 20
      `),
      pool.query<{ reporters: number }>(`
        select count(*)::int as reporters
          from (
            select reporter_id
              from public.reports
             where status = 'open' and created_at > now() - interval '7 days'
             group by reporter_id
            having count(*) >= 3
          ) as repeated
      `),
      pool.query<{ target_type: string; target_id: string; reporters: number }>(`
        select coalesce(target_type, 'cible') as target_type,
               coalesce(post_id, comment_id, message_id, reported_user,
                        story_id, direct_message_id)::text as target_id,
               count(distinct reporter_id)::int as reporters
          from public.reports
         where status = 'open' and created_at > now() - interval '7 days'
           and coalesce(post_id, comment_id, message_id, reported_user,
                        story_id, direct_message_id) is not null
         group by 1, 2
        having count(distinct reporter_id) >= 3
         order by reporters desc
         limit 5
      `),
      pool.query<{ recent_reporters: number }>(`
        select count(distinct r.reporter_id)::int as recent_reporters
          from public.reports r
          join public.users u on u.id = r.reporter_id
         where r.status = 'open'
           and r.created_at > now() - interval '24 hours'
           and u.created_at > now() - interval '7 days'
      `),
    ]);

    const counts = queues.rows[0] ?? {
      open_reports: 0,
      oldest_hours: null,
      urgent_cases: 0,
      unassigned: 0,
    };
    const findings: BotFinding[] = [];
    const escalated = stale.rows.filter((row) => row.reporters >= 3);

    if (counts.urgent_cases > 0) {
      findings.push({
        bot: "argus",
        severity: "critical",
        title: "Dossiers urgents sans décision",
        detail: `${counts.urgent_cases} dossier(s) urgents sont encore ouverts ou en cours.`,
        evidence: { urgent_cases: counts.urgent_cases },
        action: "traiter en priorité dans la console de modération",
      });
    }
    if (counts.unassigned > 0) {
      findings.push({
        bot: "argus",
        severity: "warning",
        title: "Dossiers sans responsable",
        detail: `${counts.unassigned} dossier(s) ouverts depuis plus de 24 h n'ont pas d'assignation.`,
        evidence: { unassigned: counts.unassigned },
        action: "assigner un relecteur",
      });
    }
    if ((counts.oldest_hours ?? 0) >= 48) {
      findings.push({
        bot: "argus",
        severity: "warning",
        title: "Signalement le plus ancien bloqué",
        detail: `Le plus ancien signalement ouvert attend depuis ${Math.round(counts.oldest_hours ?? 0)} h.`,
        evidence: { oldest_hours: Math.round(counts.oldest_hours ?? 0) },
        action: "relire la file",
      });
    }
    if (escalated.length > 0) {
      // Écriture bornée : uniquement une priorité, jamais une sanction. Le
      // dossier garde sa trace et reste décidé par un humain.
      const ids = escalated.map((row) => row.id);
      const updated = await pool.query<{ id: string }>(
        `update public.moderation_cases
            set priority = 'high', updated_at = now()
          where id = any($1::uuid[]) and status in ('open', 'triaged')
          returning id::text as id`,
        [ids],
      );
      for (const row of updated.rows) {
        await pool
          .query(
            `insert into public.moderation_case_events (case_id, event, details)
             values ($1, 'case.escalated.bot', $2::jsonb)`,
            [row.id, JSON.stringify({ bot: "argus", reason: "répétition de signalements" })],
          )
          .catch(() => undefined);
      }
      findings.push({
        bot: "argus",
        severity: "warning",
        title: "Dossiers sous-estimés escaladés",
        detail: `${updated.rowCount ?? 0} dossier(s) avec au moins 3 signalements sont passés en priorité haute.`,
        evidence: { escalated: updated.rowCount ?? 0 },
        action: "priorité haute appliquée, décision toujours humaine",
      });
    }
    if (Number(reporters.rows[0]?.reporters ?? 0) > 0) {
      findings.push({
        bot: "argus",
        severity: "warning",
        title: "Signalements répétés par un même compte",
        detail: `${reporters.rows[0]?.reporters} compte(s) ont ouvert au moins 3 signalements en 7 jours.`,
        evidence: { reporters: reporters.rows[0]?.reporters ?? 0 },
        action: "vérifier s'il s'agit d'un veilleur légitime ou d'un raid",
      });
    }
    if (watchlist.rows.length > 0) {
      // Plusieurs comptes distincts sur la même cible : ce n'est plus un
      // désaccord isolé, c'est un faisceau. On le montre sans trancher.
      findings.push({
        bot: "argus",
        severity: "warning",
        title: "Même cible signalée par plusieurs comptes",
        detail: `${watchlist.rows.length} cible(s) ont au moins 3 signaleurs distincts sur 7 jours.`,
        evidence: {
          targets: watchlist.rows.map(
            (row) => `${row.target_type}:${row.target_id.slice(0, 8)} (${row.reporters})`,
          ),
        },
        action: "relire la cible et comparer les signaleurs avant toute sanction",
      });
    }
    const recentReporters = Number(raid.rows[0]?.recent_reporters ?? 0);
    if (recentReporters >= 3) {
      findings.push({
        bot: "argus",
        severity: "warning",
        title: "Comptes récents qui signalent en série",
        detail: `${recentReporters} comptes créés depuis moins de 7 jours ont signalé en 24 h.`,
        evidence: { recent_reporters: recentReporters },
        action: "vérifier l'âge des comptes et les cibles communes (raid possible)",
      });
    }

    return {
      findings,
      summary: {
        openReports: counts.open_reports,
        urgentCases: counts.urgent_cases,
        unassigned: counts.unassigned,
        escalated: escalated.length,
        watchlist: watchlist.rows.length,
        recentReporters,
      },
    };
  } catch {
    return {
      findings: [
        {
          bot: "argus",
          severity: "warning",
          title: "File de modération illisible",
          detail: "La lecture des dossiers a échoué ; la migration 076 est-elle appliquée ?",
          action: "vérifier le schéma",
        },
      ],
      summary: { error: true },
    };
  }
}

async function runPulse(): Promise<{ findings: BotFinding[]; summary: Record<string, unknown> }> {
  try {
    const [overview, telemetry, freshness] = await Promise.all([
      readOverview("bot:pulse"),
      readTelemetry("bot:pulse"),
      getPostgresPool().query<{ hours: number | null; last_24h: number }>(`
        select extract(epoch from now() - max(created_at)) / 3600 as hours,
               (count(*) filter (where created_at > now() - interval '24 hours'))::int as last_24h
          from public.telemetry_events
      `),
    ]);
    const findings: BotFinding[] = [];
    const { totals, activity, signups } = overview;
    const crashFree =
      telemetry.totals.sessions > 0
        ? telemetry.totals.crash_free_sessions / telemetry.totals.sessions
        : null;
    const errorRate =
      telemetry.totals.events > 0 ? telemetry.totals.errors / telemetry.totals.events : null;
    const silentHours = Number(freshness.rows[0]?.hours ?? 0);
    const events24h = Number(freshness.rows[0]?.last_24h ?? 0);

    if (telemetry.totals.events === 0) {
      findings.push({
        bot: "pulse",
        severity: "critical",
        title: "Aucune télémétrie reçue",
        detail:
          "Zéro événement sur 30 jours. Soit l'instrumentation est coupée, soit la migration 098 n'est pas appliquée.",
        evidence: { windowDays: 30 },
        action: "vérifier /api/telemetry et la table telemetry_events",
      });
    } else if (telemetry.totals.events > 0 && silentHours > 6) {
      // Des événements existent sur 30 jours mais plus rien depuis des heures :
      // l'instrumentation s'est tue, ou les écrans ne sont plus visités.
      findings.push({
        bot: "pulse",
        severity: "warning",
        title: "Télémétrie silencieuse",
        detail: `Dernier événement il y a ${Math.round(silentHours)} h, ${events24h} événement(s) sur 24 h.`,
        evidence: { silent_hours: Math.round(silentHours), events_24h: events24h },
        action: "vérifier l'envoi client et /api/telemetry",
      });
    } else if (crashFree !== null && crashFree < 0.95) {
      findings.push({
        bot: "pulse",
        severity: "critical",
        title: "Taux de sessions sans erreur sous 95 %",
        detail: `${Math.round(crashFree * 1000) / 10} % des sessions sont sans erreur.`,
        evidence: { crash_free_rate: crashFree },
        action: "ouvrir un incident et lire les erreurs groupées",
      });
    } else if (crashFree !== null && crashFree < 0.99) {
      findings.push({
        bot: "pulse",
        severity: "warning",
        title: "Fiabilité sous le seuil de 99 %",
        detail: `${Math.round(crashFree * 1000) / 10} % des sessions sont sans erreur.`,
        evidence: { crash_free_rate: crashFree },
        action: "surveiller les erreurs les plus fréquentes",
      });
    }

    if (errorRate !== null && errorRate >= 0.03) {
      findings.push({
        bot: "pulse",
        severity: "critical",
        title: "Taux d'erreur supérieur à 3 %",
        detail: `${Math.round(errorRate * 1000) / 10} % des événements sont des erreurs.`,
        evidence: { error_rate: errorRate, errors: telemetry.totals.errors },
        action: "ouvrir un incident",
      });
    } else if (errorRate !== null && errorRate >= 0.01) {
      findings.push({
        bot: "pulse",
        severity: "warning",
        title: "Taux d'erreur inhabituel",
        detail: `${Math.round(errorRate * 1000) / 10} % des événements sont des erreurs.`,
        evidence: { error_rate: errorRate },
        action: "regarder les écrans concernés",
      });
    }

    const last7 = signups.slice(-7).reduce((sum, row) => sum + row.count, 0);
    const previous7 = signups.slice(-14, -7).reduce((sum, row) => sum + row.count, 0);
    if (previous7 >= 10 && last7 < previous7 * 0.5) {
      findings.push({
        bot: "pulse",
        severity: "warning",
        title: "Inscriptions en forte baisse",
        detail: `${last7} inscriptions sur 7 jours contre ${previous7} la semaine précédente.`,
        evidence: { last7, previous7 },
        action: "vérifier l'acquisition et les erreurs d'inscription",
      });
    }

    if (totals.users > 0 && activity.dau === 0) {
      findings.push({
        bot: "pulse",
        severity: "warning",
        title: "Aucune activité quotidienne",
        detail: "Aucun utilisateur actif sur les dernières 24 h.",
        evidence: { dau: activity.dau, users: totals.users },
        action: "vérifier les sessions et l'instrumentation",
      });
    }

    return {
      findings,
      summary: {
        users: totals.users,
        sessionsActive: totals.sessions_active,
        dau: activity.dau,
        mau: activity.mau,
        events: telemetry.totals.events,
        crashFree,
        errorRate,
        silentHours,
        events24h,
      },
    };
  } catch {
    return {
      findings: [
        {
          bot: "pulse",
          severity: "warning",
          title: "Télémétrie indisponible",
          detail: "Pulse n'a pas pu lire les agrégats.",
          action: "vérifier la base et la migration 098",
        },
      ],
      summary: { error: true },
    };
  }
}

/**
 * Donne une mémoire aux constats : un même titre déjà vu garde son âge et son
 * nombre de passages. L'alerte devient un suivi, pas une notification neuve.
 */
async function annotateFindings(findings: BotFinding[]): Promise<BotFinding[]> {
  if (findings.length === 0) return findings;
  try {
    const rows = await getPostgresPool().query<{
      bot: string;
      title: string;
      seen: number;
      first_seen: string;
    }>(`
      select bot, title, count(*)::int as seen, min(created_at)::text as first_seen
        from public.bot_findings
       where created_at > now() - interval '30 days'
       group by bot, title
    `);
    const history = new Map(
      rows.rows.map((row) => [`${row.bot}|${row.title.slice(0, 160)}`, row]),
    );
    return findings.map((finding) => {
      const past = history.get(`${finding.bot}|${finding.title.slice(0, 160)}`);
      return {
        ...finding,
        evidence: {
          ...(finding.evidence ?? {}),
          seen: past ? past.seen + 1 : 1,
          ...(past ? { firstSeenAt: past.first_seen } : {}),
        },
      };
    });
  } catch {
    return findings;
  }
}

async function persist(run: BotRun, actorId: string | null): Promise<BotRun> {
  try {
    const pool = getPostgresPool();
    const inserted = await pool.query<{ id: string }>(
      `insert into public.bot_runs
         (trigger_kind, actor_id, status, findings, critical, duration_ms, summary, started_at, finished_at)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
       returning id::text as id`,
      [
        run.trigger,
        actorId,
        run.status,
        run.findings.length,
        run.critical,
        run.durationMs,
        JSON.stringify(run.summary),
        run.startedAt,
        run.finishedAt,
      ],
    );
    const runId = inserted.rows[0]?.id;
    if (!runId) return run;

    for (const finding of run.findings) {
      await pool.query(
        `insert into public.bot_findings
           (run_id, bot, severity, title, detail, evidence, action)
         values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
        [
          runId,
          finding.bot,
          finding.severity,
          finding.title.slice(0, 160),
          finding.detail.slice(0, 2000),
          JSON.stringify(finding.evidence ?? {}),
          (finding.action ?? "").slice(0, 240),
        ],
      );
    }
    return { ...run, id: runId, persisted: true };
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== "42P01") {
      console.error(
        "[bots] historique non enregistré",
        error instanceof Error ? error.message : String(error),
      );
    }
    return { ...run, persisted: false };
  }
}

/** Exécute les trois bots. Ne lève jamais : rend un rapport, persisté si possible. */
export async function runBotFleet(input: {
  trigger: "manual" | "cron";
  actorId?: string | null;
}): Promise<BotRun> {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();

  const [atlas, argus, pulse] = await Promise.all([runAtlas(), runArgus(), runPulse()]);
  const findings = await annotateFindings([
    ...atlas.findings,
    ...argus.findings,
    ...pulse.findings,
  ]);
  const critical = findings.filter((finding) => finding.severity === "critical").length;

  // Un incident par famille critique, jamais un par constat : la sécurité
  // regroupe déjà par nature et par fenêtre de quinze minutes.
  for (const finding of findings.filter((item) => item.severity === "critical")) {
    await recordSecurityEvent({
      kind: `bot.${finding.bot}`,
      severity: "critical",
      actorId: input.actorId ?? null,
      subject: finding.title,
      details: { detail: finding.detail, evidence: finding.evidence ?? {} },
    }).catch(() => undefined);
  }

  const run: BotRun = {
    id: null,
    persisted: false,
    trigger: input.trigger,
    status: severityOf(findings),
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    findings,
    critical,
    summary: {
      bots: {
        atlas: atlas.summary,
        argus: argus.summary,
        pulse: pulse.summary,
      },
      total: findings.length,
      critical,
    },
  };
  return persist(run, input.actorId ?? null);
}
