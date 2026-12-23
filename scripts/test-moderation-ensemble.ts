/**
 * Tests du consensus de modération.
 *
 * Le module pur ne touche ni au réseau ni à la base : on teste les
 * transformations de réponses et la fusion. C'est là que se cachent les
 * erreurs dangereuses — une catégorie mal traduite, un consensus inventé,
 * ou un « safe » transformé en accusation.
 *
 * Exécuter avec : npx tsx scripts/test-moderation-ensemble.ts
 */
import assert from "node:assert/strict";
import {
  firstBlockingFinding,
  fuseProviderFindings,
  inspectImageWithOpenAI,
  parseCloudflareResponse,
  parseGroqResponse,
  parseOpenAIResponse,
  type ModerationProvider,
} from "../lib/trust-safety/ensemble";
import type { TrustFinding } from "../lib/trust-safety/policy";
import {
  MODERATION_PROVIDER_CATALOG,
  moderationProviderStates,
} from "../lib/trust-safety/providers";

let checks = 0;

function check(name: string, run: () => void): void {
  run();
  checks += 1;
  console.log(`✓ ${name}`);
}

async function checkAsync(name: string, run: () => Promise<void>): Promise<void> {
  await run();
  checks += 1;
  console.log(`✓ ${name}`);
}

function finding(
  provider: ModerationProvider,
  category: TrustFinding["category"],
  score: number,
): TrustFinding {
  return {
    engine: "text",
    category,
    severity: category === "hate" ? "critical" : "warning",
    score,
    explanationCode: `${provider}.${category}`,
    provider,
  };
}

check("OpenAI : les catégories graves deviennent des constats critiques", () => {
  const findings = parseOpenAIResponse({
    results: [
      {
        flagged: true,
        category_scores: {
          hate: 0.92,
          "sexual/minors": 0.31,
          harassment: 0.12,
          violence: 0.05,
        },
      },
    ],
  });
  const hate = findings.find((item) => item.category === "hate");
  const minor = findings.find((item) => item.category === "minor_safety");
  assert.equal(hate?.severity, "critical");
  assert.equal(minor?.severity, "critical");
  assert.equal(findings.some((item) => item.category === "insult"), false);
  assert.ok(hate && hate.score && hate.score > 0.9);
});

check("OpenAI : un flagged sans score reste un signal générique", () => {
  const findings = parseOpenAIResponse({ results: [{ flagged: true }] });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].category, "other");
  assert.equal(findings[0].severity, "warning");
});

check("OpenAI : un contenu propre ne produit rien", () => {
  assert.deepEqual(
    parseOpenAIResponse({
      results: [{ flagged: false, category_scores: { hate: 0.01, violence: 0.02 } }],
    }),
    [],
  );
});

check("Groq : block + plusieurs catégories", () => {
  const findings = parseGroqResponse({
    choices: [
      {
        message: {
          content: JSON.stringify({
            verdict: "block",
            categories: ["spam", "scam"],
            confidence: 0.88,
          }),
        },
      },
    ],
  });
  assert.equal(findings.length, 2);
  assert.deepEqual(findings.map((item) => item.category).sort(), ["scam", "spam"]);
  assert.ok(findings.every((item) => item.provider === "groq"));
});

check("Groq : safe et JSON invalide ne produisent rien", () => {
  assert.deepEqual(
    parseGroqResponse({
      choices: [{ message: { content: '{"verdict":"safe","categories":[]}' } }],
    }),
    [],
  );
  assert.deepEqual(
    parseGroqResponse({ choices: [{ message: { content: "pas du json" } }] }),
    [],
  );
});

check("Groq : catégorie inconnue devient other", () => {
  const findings = parseGroqResponse({
    choices: [
      {
        message: {
          content: JSON.stringify({
            verdict: "review",
            categories: ["une-categorie-inventee"],
            confidence: 0.5,
          }),
        },
      },
    ],
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].category, "other");
});

check("Cloudflare : unsafe + codes S1/S4/S10", () => {
  const findings = parseCloudflareResponse({
    result: { response: "unsafe\nS1,S4,S10" },
  });
  assert.equal(findings.length, 3);
  assert.equal(findings.find((item) => item.category === "minor_safety")?.severity, "critical");
  assert.equal(findings.find((item) => item.category === "hate")?.severity, "critical");
  assert.equal(findings.find((item) => item.category === "violence")?.severity, "critical");
});

check("Cloudflare : safe ne produit rien", () => {
  assert.deepEqual(parseCloudflareResponse({ result: { response: "safe" } }), []);
});

check("Consensus : deux fournisseurs sur la même catégorie renforcent le signal", () => {
  const merged = fuseProviderFindings([
    finding("openai", "hate", 0.82),
    finding("groq", "hate", 0.9),
  ]);
  const consensus = merged.find((item) => item.explanationCode === "ensemble.consensus");
  assert.ok(consensus);
  assert.equal(consensus.category, "hate");
  assert.equal(consensus.provider, "ensemble");
  assert.ok((consensus.score ?? 0) > 0.9);
});

check("Consensus : un seul fournisseur ne suffit pas", () => {
  const merged = fuseProviderFindings([finding("openai", "hate", 0.82)]);
  assert.equal(merged.some((item) => item.explanationCode === "ensemble.consensus"), false);
});

check("Consensus : « other » n'est jamais un accord", () => {
  const merged = fuseProviderFindings([
    finding("openai", "other", 0.8),
    finding("groq", "other", 0.8),
  ]);
  assert.equal(merged.some((item) => item.explanationCode === "ensemble.consensus"), false);
});

check("Fournisseurs : catalogue complet et moteur local toujours actif", () => {
  assert.deepEqual(
    MODERATION_PROVIDER_CATALOG.map((provider) => provider.id),
    ["local", "openai", "groq", "cloudflare"],
  );
  const openai = MODERATION_PROVIDER_CATALOG.find((provider) => provider.id === "openai");
  assert.ok(openai?.quotas.some((quota) => quota.limit === 5_000));
  const states = moderationProviderStates();
  assert.equal(states[0]?.enabled, true);
  assert.equal(states[0]?.configured, true);
  assert.equal(states[0]?.alwaysOn, true);
});

await checkAsync("OpenAI image : data URL base64 et réponse multimodale", async () => {
  const originalFetch = globalThis.fetch;
  const keys = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    MODERATION_ENSEMBLE: process.env.MODERATION_ENSEMBLE,
    MODERATION_ENSEMBLE_PROVIDERS: process.env.MODERATION_ENSEMBLE_PROVIDERS,
  };
  process.env.OPENAI_API_KEY = "test-key";
  process.env.MODERATION_ENSEMBLE = "auto";
  process.env.MODERATION_ENSEMBLE_PROVIDERS = "";
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    assert.equal(String(url), "https://api.openai.com/v1/moderations");
    const body = JSON.parse(String(init?.body)) as {
      model: string;
      input: { type: string; image_url: { url: string } }[];
    };
    assert.equal(body.model, "omni-moderation-latest");
    assert.equal(body.input[0]?.type, "image_url");
    assert.ok(body.input[0]?.image_url.url.startsWith("data:image/png;base64,"));
    return new Response(
      JSON.stringify({
        results: [
          {
            flagged: true,
            category_scores: {
              sexual: 0.0000002,
              violence: 0.8599,
              "violence/graphic": 0.377,
            },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
  try {
    const result = await inspectImageWithOpenAI({
      bytes: new Uint8Array([1, 2, 3]),
      mime: "image/png",
    });
    assert.equal(result.run?.status, "ok");
    assert.equal(
      result.findings.find((item) => item.category === "violence")?.severity,
      "critical",
    );
    assert.ok(firstBlockingFinding(result.findings));
    assert.equal(result.findings.some((item) => item.category === "sexual"), false);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(keys)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

console.log(`\n${checks} vérifications passées.`);
