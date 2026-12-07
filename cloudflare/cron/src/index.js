/**
 * devnet-cron — l'horloge de DevNet.
 *
 * Un Worker séparé, sans route publique, qui appelle les trois routes de
 * tâches de l'application au rythme voulu. Il existe parce que le forfait
 * Vercel Hobby ne permet qu'un cron par jour : les sentinelles ont besoin
 * d'un passage toutes les trente minutes.
 *
 * Principes :
 *  - le secret n'est jamais dans le dépôt : `CRON_SECRET` est un secret
 *    Wrangler, posé à la main et tourné sans redéploiement ;
 *  - un échec du Worker principal bascule sur l'origine de secours ;
 *  - chaque exécution est journalisée en JSON, sans donnée personnelle ;
 *  - `HEARTBEAT_URL` (optionnel) reçoit un ping après succès : c'est la
 *    sonde « chien de garde » de Better Stack, UptimeRobot ou Cronitor.
 */

const JOBS = {
  "*/30 * * * *": {
    name: "sentinels",
    path: "/api/cron/sentinels",
    timeoutMs: 25_000,
  },
  "0 9 * * *": {
    name: "bots",
    path: "/api/cron/bots",
    timeoutMs: 55_000,
  },
  "0 3 * * *": {
    name: "purge-media",
    path: "/api/cron/purge-media",
    timeoutMs: 25_000,
  },
};

/** Le préfixe d'origine, sans slash final, ou null si mal configuré. */
function origin(value) {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

async function callOrigin(base, job, secret) {
  const response = await fetch(new URL(job.path, base), {
    method: "GET",
    headers: {
      authorization: `Bearer ${secret}`,
      "user-agent": "devnet-cron/1.0",
      accept: "application/json",
    },
    signal: AbortSignal.timeout(job.timeoutMs),
  });

  // On ne journalise jamais le corps entier : les routes ne renvoient que
  // des compteurs, mais un corps inattendu ne doit pas atterrir dans les
  // logs. 240 caractères suffisent à identifier une erreur.
  const text = await response.text().catch(() => "");
  return {
    status: response.status,
    ok: response.ok,
    body: text.slice(0, 240),
  };
}

async function run(job, env, scheduledAt) {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) {
    console.error(JSON.stringify({
      event: "cron.misconfigured",
      job: job.name,
      reason: "CRON_SECRET absent",
    }));
    return;
  }

  const origins = [origin(env.APP_ORIGIN), origin(env.FALLBACK_ORIGIN)]
    .filter(Boolean)
    .filter((value, index, all) => all.indexOf(value) === index);

  if (origins.length === 0) {
    console.error(JSON.stringify({
      event: "cron.misconfigured",
      job: job.name,
      reason: "aucune origine valide",
    }));
    return;
  }

  const started = Date.now();
  let last = null;

  for (const base of origins) {
    const attemptStarted = Date.now();
    try {
      const result = await callOrigin(base, job, secret);
      last = { ...result, origin: base, durationMs: Date.now() - attemptStarted };
      console.log(JSON.stringify({
        event: "cron.job",
        job: job.name,
        origin: base,
        status: result.status,
        durationMs: last.durationMs,
        scheduledAt,
      }));

      if (result.ok) {
        await heartbeat(env, {
          job: job.name,
          status: result.status,
          durationMs: Date.now() - started,
        });
        return;
      }

      // 401/403 : le secret est faux ou absent de l'application. Rejouer
      // sur l'autre origine ne changerait rien et multiplierait les
      // requêtes refusées.
      if (result.status === 401 || result.status === 403) break;
    } catch (error) {
      last = {
        status: 0,
        error: error instanceof Error ? error.message : String(error),
        origin: base,
        durationMs: Date.now() - attemptStarted,
      };
      console.error(JSON.stringify({
        event: "cron.network_error",
        job: job.name,
        origin: base,
        error: last.error,
      }));
    }
  }

  // Une tâche qui échoue ne fait pas échouer le Worker : Cloudflare ne
  // rejoue pas les crons, et une exception ne ferait que produire un log
  // moins lisible. L'alerte part du heartbeat, qui n'est pas appelé.
  console.error(JSON.stringify({
    event: "cron.failed",
    job: job.name,
    last,
    durationMs: Date.now() - started,
    scheduledAt,
  }));
}

async function heartbeat(env, payload) {
  if (!env.HEARTBEAT_URL) return;
  try {
    await fetch(env.HEARTBEAT_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5_000),
    });
  } catch (error) {
    // La sonde est un confort : son échec ne doit pas masquer le succès
    // de la tâche qu'elle surveille.
    console.warn(JSON.stringify({
      event: "cron.heartbeat_failed",
      job: payload.job,
      error: error instanceof Error ? error.message : String(error),
    }));
  }
}

export default {
  async scheduled(controller, env, _ctx) {
    const job = JOBS[controller.cron];
    if (!job) {
      console.error(JSON.stringify({
        event: "cron.unknown",
        cron: controller.cron,
      }));
      return;
    }

    await run(job, env, new Date(controller.scheduledTime).toISOString());
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({
        service: "devnet-cron",
        ok: true,
        jobs: JOBS,
        origins: [origin(env.APP_ORIGIN), origin(env.FALLBACK_ORIGIN)].filter(Boolean),
        secretConfigured: Boolean(env.CRON_SECRET?.trim()),
        heartbeatConfigured: Boolean(env.HEARTBEAT_URL),
      });
    }
    return new Response("Not Found", { status: 404 });
  },
};
