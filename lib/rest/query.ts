import { functionCall } from "@/lib/rest/functions";
import { loadRestSchema, type RestForeignKey, type RestTable } from "./schema";
import { evaluateText } from "@/lib/moderation/service";
import { blockedDomains } from "@/lib/trust-safety/engine";
import {
  ensembleSettings,
  firstBlockingFinding,
  inspectWithEnsemble,
} from "@/lib/trust-safety/ensemble";
import { analyzeInserted, storeFlags, type PendingFlag } from "./post-write";
import { inspectLinks } from "@/lib/trust-safety/engines/link";
import { inspectSecrets } from "@/lib/trust-safety/engines/secrets";

export type RestRow = Record<string, unknown>;
export type RestQuery = <T extends RestRow = RestRow>(
  sql: string,
  values?: unknown[],
) => Promise<T[]>;

export interface RestInput {
  table: string;
  method: string;
  searchParams: URLSearchParams;
  body: unknown;
  prefer: string;
  accept: string;
  query: RestQuery;
  /** Chiffre les champs sensibles après la modération, avant l'écriture. */
  encodeRow?: (table: string, row: RestRow) => Promise<RestRow>;
  /** Déchiffre les champs sensibles avant de rendre la ligne au client. */
  decodeRow?: (table: string, row: RestRow) => Promise<RestRow>;
}

export interface RestOutput {
  rows: RestRow[] | null;
  count: number | null;
  single: boolean;
}

export class RestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: string | null = null,
  ) {
    super(message);
    this.name = "RestError";
  }
}

const RESERVED = new Set([
  "select",
  "order",
  "limit",
  "offset",
  "on_conflict",
  "columns",
  "or",
  "and",
  "not",
]);

const EMBED_RE =
  /([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([A-Za-z_][A-Za-z0-9_]*)(?:!([A-Za-z_][A-Za-z0-9_]*))?\s*\(([^)]*)\)/g;

function quote(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function splitTopLevel(input: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let current = "";
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (char === '"' && input[i - 1] !== "\\") quoted = !quoted;
    if (!quoted) {
      if (char === "(" || char === "{") depth += 1;
      else if (char === ")" || char === "}") depth -= 1;
      else if (char === separator && depth === 0) {
        parts.push(current.trim());
        current = "";
        continue;
      }
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function decodeValue(raw: string): string | null {
  const value = raw.trim();
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  if (value === "null") return null;
  return value;
}

function decodeArray(raw: string): unknown[] {
  const value = raw.trim();
  if (!value.startsWith("{") || !value.endsWith("}")) return [decodeValue(value)];
  const inner = value.slice(1, -1);
  if (!inner.trim()) return [];
  return splitTopLevel(inner, ",").map(decodeValue);
}

function requireTable(schemaTables: Map<string, RestTable>, name: string): RestTable {
  const table = schemaTables.get(name);
  if (!table) throw new RestError(404, "42P01", `relation "public.${name}" does not exist`);
  return table;
}

function requireColumn(table: RestTable, name: string): string {
  if (!table.columns.has(name)) {
    throw new RestError(400, "42703", `column "${name}" does not exist on "${table.name}"`);
  }
  return name;
}

/**
 * « Toutes les colonnes » veut dire toutes celles qu'un membre peut lire :
 * PostgreSQL refuse `select *` dès qu'une seule lui est interdite.
 */
function everyColumn(table: RestTable): string {
  const columns = [...table.columns.values()];
  if (columns.every((column) => column.readable)) return "b.*";
  return columns.filter((column) => column.readable).map((column) => `b.${quote(column.name)}`).join(", ");
}

interface Embed {
  alias: string;
  table: string;
  constraint: string | null;
  columns: string[] | null;
}

interface Selection {
  base: string[];
  embeds: Embed[];
  allColumns: boolean;
}

function parseSelection(input: string | null): Selection {
  if (!input) return { base: [], embeds: [], allColumns: true };
  const embeds: Embed[] = [];
  const rest = input.replace(EMBED_RE, (_m, alias: string, table: string, constraint: string, columns: string) => {
    embeds.push({
      alias,
      table,
      constraint: constraint || null,
      columns: columns.trim() ? columns.split(",").map((c) => c.trim()).filter(Boolean) : null,
    });
    return "";
  });

  const base: string[] = [];
  let allColumns = false;
  for (const part of rest.split(",")) {
    const value = part.trim();
    if (!value) continue;
    if (value === "*") allColumns = true;
    else base.push(value);
  }
  return { base, embeds, allColumns };
}

function findForeignKey(
  schemaForeignKeys: RestForeignKey[],
  sourceTable: string,
  targetTable: string,
  constraint: string | null,
): RestForeignKey {
  const matches = schemaForeignKeys.filter((fk) => {
    if (fk.sourceTable !== sourceTable || fk.targetTable !== targetTable) return false;
    return constraint ? fk.name === constraint : true;
  });
  if (matches.length === 0) {
    throw new RestError(
      400,
      "PGRST200",
      `no relationship found between "${sourceTable}" and "${targetTable}"`,
    );
  }
  if (!constraint && matches.length > 1) {
    throw new RestError(
      400,
      "PGRST201",
      `more than one relationship found between "${sourceTable}" and "${targetTable}"`,
    );
  }
  return matches[0];
}

function baseColumnExpression(table: RestTable, item: string): string {
  const colon = item.indexOf(":");
  const source = colon === -1 ? item : item.slice(colon + 1).trim();
  const alias = colon === -1 ? source : item.slice(0, colon).trim();
  requireColumn(table, source);
  return alias === source
    ? `b.${quote(source)}`
    : `b.${quote(source)} as ${quote(alias)}`;
}

function embedParts(
  schemaTables: Map<string, RestTable>,
  schemaForeignKeys: RestForeignKey[],
  sourceTable: RestTable,
  embed: Embed,
): { select: string; join: string } {
  const target = requireTable(schemaTables, embed.table);
  const fk = findForeignKey(schemaForeignKeys, sourceTable.name, target.name, embed.constraint);
  const columns = embed.columns ?? [...target.columns.values()].filter((c) => c.readable).map((c) => c.name);
  for (const column of columns) requireColumn(target, column);
  const object = columns
    .map((column) => `'${column.replace(/'/g, "''")}', r.${quote(column)}`)
    .join(", ");
  const join = fk.sourceColumns
    .map((source, index) => `r.${quote(fk.targetColumns[index])} = b.${quote(source)}`)
    .join(" and ");
  const alias = `${embed.alias}_embed`;
  return {
    select: `${quote(alias)}.${quote(embed.alias)}`,
    join:
      `left join lateral (` +
      `select jsonb_build_object(${object}) as ${quote(embed.alias)} ` +
      `from public.${quote(target.name)} r where ${join} limit 1` +
      `) ${quote(alias)} on true`,
  };
}

function selectSql(
  schemaTables: Map<string, RestTable>,
  schemaForeignKeys: RestForeignKey[],
  table: RestTable,
  selection: Selection,
): { select: string; joins: string } {
  const parts: string[] = [];
  if (selection.allColumns) parts.push(everyColumn(table));
  for (const item of selection.base) parts.push(baseColumnExpression(table, item));
  const joins: string[] = [];
  for (const embed of selection.embeds) {
    const part = embedParts(schemaTables, schemaForeignKeys, table, embed);
    parts.push(part.select);
    joins.push(part.join);
  }
  return {
    select: parts.length > 0 ? parts.join(", ") : everyColumn(table),
    joins: joins.join(" "),
  };
}

interface FilterContext {
  table: RestTable;
  values: unknown[];
  clauses: string[];
}

function addValue(context: FilterContext, value: unknown): string {
  context.values.push(value);
  return `$${context.values.length}`;
}

function filterClause(
  context: FilterContext,
  column: string,
  operator: string,
  value: string,
): string {
  requireColumn(context.table, column);
  const ref = `b.${quote(column)}`;
  switch (operator) {
    case "eq":
      if (value === "null") return `${ref} is null`;
      return `${ref} = ${addValue(context, decodeValue(value))}`;
    case "neq":
      if (value === "null") return `${ref} is not null`;
      return `${ref} <> ${addValue(context, decodeValue(value))}`;
    case "gt":
      return `${ref} > ${addValue(context, decodeValue(value))}`;
    case "gte":
      return `${ref} >= ${addValue(context, decodeValue(value))}`;
    case "lt":
      return `${ref} < ${addValue(context, decodeValue(value))}`;
    case "lte":
      return `${ref} <= ${addValue(context, decodeValue(value))}`;
    case "like":
      return `${ref} like ${addValue(context, decodeValue(value))}`;
    case "ilike":
      return `${ref} ilike ${addValue(context, decodeValue(value))}`;
    case "is": {
      const lowered = value.toLowerCase();
      if (lowered === "null") return `${ref} is null`;
      if (lowered === "true") return `${ref} is true`;
      if (lowered === "false") return `${ref} is false`;
      throw new RestError(400, "PGRST100", `invalid is filter: ${value}`);
    }
    case "in": {
      const inner = value.trim().replace(/^\(/, "").replace(/\)$/, "");
      const items = splitTopLevel(inner, ",").map(decodeValue);
      if (items.length === 0) return "false";
      const placeholders = items.map((item) => addValue(context, item));
      return `${ref} in (${placeholders.join(", ")})`;
    }
    case "isdistinct":
      return `${ref} is distinct from ${addValue(context, decodeValue(value))}`;
    case "contains":
    case "cs":
      return `${ref} @> ${addValue(context, decodeArray(value))}`;
    case "containedBy":
    case "cd":
      return `${ref} <@ ${addValue(context, decodeArray(value))}`;
    case "overlaps":
    case "ov":
      return `${ref} && ${addValue(context, decodeArray(value))}`;
    default:
      throw new RestError(400, "PGRST100", `unsupported operator "${operator}"`);
  }
}

function groupClause(context: FilterContext, expression: string, joiner: "and" | "or"): string {
  const inner = expression.trim().replace(/^\(/, "").replace(/\)$/, "");
  const items = splitTopLevel(inner, ",");
  const clauses: string[] = [];
  for (const item of items) {
    let value = item.trim();
    let negate = false;
    if (value.startsWith("not.")) {
      negate = true;
      value = value.slice(4);
    }
    if (value.startsWith("and(")) {
      const clause = groupClause(context, value.slice(4, -1), "and");
      clauses.push(negate ? `not (${clause})` : clause);
      continue;
    }
    if (value.startsWith("or(")) {
      const clause = groupClause(context, value.slice(3, -1), "or");
      clauses.push(negate ? `not (${clause})` : clause);
      continue;
    }
    const first = value.indexOf(".");
    const second = value.indexOf(".", first + 1);
    if (first === -1 || second === -1) {
      throw new RestError(400, "PGRST100", `invalid filter "${item}"`);
    }
    let column = value.slice(0, first);
    let operator = value.slice(first + 1, second);
    const rest = value.slice(second + 1);
    let itemNegate = negate;
    if (column === "not") {
      itemNegate = true;
      const next = operator.indexOf(".");
      if (next === -1) throw new RestError(400, "PGRST100", `invalid filter "${item}"`);
      column = operator.slice(0, next);
      operator = operator.slice(next + 1);
    }
    if (operator.startsWith("not.")) {
      itemNegate = true;
      operator = operator.slice(4);
    }
    const clause = filterClause(context, column, operator, rest);
    clauses.push(itemNegate ? `not (${clause})` : clause);
  }
  if (clauses.length === 0) return "true";
  return clauses.join(` ${joiner} `);
}

function whereSql(context: FilterContext, searchParams: URLSearchParams): string {
  for (const [key, value] of searchParams.entries()) {
    if (RESERVED.has(key)) continue;
    if (key.startsWith("__")) continue;
    let negate = false;
    let operator = value;
    if (operator.startsWith("not.")) {
      negate = true;
      operator = operator.slice(4);
    }
    const dot = operator.indexOf(".");
    if (dot === -1) throw new RestError(400, "PGRST100", `invalid filter "${key}=${value}"`);
    let op = operator.slice(0, dot);
    const rest = operator.slice(dot + 1);
    if (op === "not") {
      negate = true;
      const next = rest.indexOf(".");
      op = rest.slice(0, next);
      const clause = filterClause(context, key, op, rest.slice(next + 1));
      context.clauses.push(negate ? `not (${clause})` : clause);
      continue;
    }
    const clause = filterClause(context, key, op, rest);
    context.clauses.push(negate ? `not (${clause})` : clause);
  }

  const or = searchParams.get("or");
  if (or) context.clauses.push(`(${groupClause(context, or, "or")})`);
  const and = searchParams.get("and");
  if (and) context.clauses.push(`(${groupClause(context, and, "and")})`);
  const not = searchParams.get("not");
  if (not) context.clauses.push(`not (${groupClause(context, not, "and")})`);

  return context.clauses.length > 0 ? `where ${context.clauses.join(" and ")}` : "";
}

function orderSql(table: RestTable, searchParams: URLSearchParams): string {
  const order = searchParams.get("order");
  if (!order) return "";
  const parts: string[] = [];
  for (const item of splitTopLevel(order, ",")) {
    const segments = item.split(".");
    const column = segments[0];
    requireColumn(table, column);
    const direction = segments.includes("desc") ? "desc" : "asc";
    const nulls = segments.includes("nullsfirst")
      ? " nulls first"
      : segments.includes("nullslast")
        ? " nulls last"
        : "";
    parts.push(`b.${quote(column)} ${direction}${nulls}`);
  }
  return parts.length > 0 ? `order by ${parts.join(", ")}` : "";
}

function limitSql(searchParams: URLSearchParams): string {
  const rawLimit = searchParams.get("limit");
  const rawOffset = searchParams.get("offset");
  const parts: string[] = [];
  if (rawLimit !== null) {
    const limit = Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 0) throw new RestError(400, "PGRST100", "invalid limit");
    parts.push(`limit ${Math.min(limit, 5_000)}`);
  }
  if (rawOffset !== null) {
    const offset = Number(rawOffset);
    if (!Number.isInteger(offset) || offset < 0) throw new RestError(400, "PGRST100", "invalid offset");
    parts.push(`offset ${offset}`);
  }
  return parts.join(" ");
}

function wantsRepresentation(prefer: string): boolean {
  return prefer.split(",").map((part) => part.trim()).includes("return=representation");
}

function wantsCount(prefer: string): boolean {
  return prefer.split(",").map((part) => part.trim()).includes("count=exact");
}

function isSingle(accept: string): boolean {
  return accept.includes("vnd.pgrst.object+json");
}

function mapError(error: unknown): RestError {
  if (error instanceof RestError) return error;
  const pg = error as { code?: string; message?: string; detail?: string };
  const code = pg.code ?? "PGRST500";
  const message = pg.message ?? "requête impossible";
  if (code === "42501") return new RestError(403, code, message, pg.detail ?? null);
  if (["23505", "23503"].includes(code)) return new RestError(409, code, message, pg.detail ?? null);
  if (["23514", "22P02", "22001", "42703", "42804"].includes(code)) {
    return new RestError(400, code, message, pg.detail ?? null);
  }
  // Un refus écrit par une fonction de la base : une règle, pas une panne.
  if (code === "P0001") return new RestError(400, code, message);
  if (code === "P0002") return new RestError(404, code, message);
  if (code === "42P01") return new RestError(404, code, message, pg.detail ?? null);
  if (code === "53300" || code.startsWith("08")) {
    return new RestError(503, code, "base de données indisponible");
  }
  return new RestError(500, code, message, pg.detail ?? null);
}

async function readRows(query: RestQuery, sql: string, values: unknown[]): Promise<RestRow[]> {
  try {
    return await query<RestRow>(sql, values);
  } catch (error) {
    throw mapError(error);
  }
}

async function encodeRows(
  input: RestInput,
  table: string,
  rows: RestRow[],
): Promise<RestRow[]> {
  if (!input.encodeRow) return rows;
  return Promise.all(rows.map((row) => input.encodeRow!(table, row)));
}

async function decodeRows(
  input: RestInput,
  table: string,
  rows: RestRow[] | null,
): Promise<RestRow[] | null> {
  if (!rows || !input.decodeRow) return rows;
  return Promise.all(rows.map((row) => input.decodeRow!(table, row)));
}

async function countRows(
  query: RestQuery,
  table: RestTable,
  where: string,
  values: unknown[],
): Promise<number> {
  const rows = await readRows(
    query,
    `select count(*)::int as n from public.${quote(table.name)} b ${where}`,
    values,
  );
  return Number(rows[0]?.n ?? 0);
}

function assertWritable(table: RestTable): void {
  if (!["r", "p"].includes(table.kind)) {
    throw new RestError(405, "PGRST105", `relation "${table.name}" is read-only`);
  }
}

function bodyRows(body: unknown): RestRow[] {
  if (Array.isArray(body)) {
    if (body.length === 0) throw new RestError(400, "PGRST102", "empty insert payload");
    if (!body.every((row) => row && typeof row === "object" && !Array.isArray(row))) {
      throw new RestError(400, "PGRST102", "insert payload must contain objects");
    }
    return body as RestRow[];
  }
  if (body && typeof body === "object") return [body as RestRow];
  throw new RestError(400, "PGRST102", "request body must be a JSON object");
}

/**
 * Prépare une valeur pour `pg` selon le type de la colonne.
 *
 * `pg` traduit un tableau JavaScript en littéral de tableau PostgreSQL
 * (`{…}`). Pour une colonne `json`/`jsonb`, ce littéral n'est pas du JSON :
 * la base répond `invalid input syntax for type json` (22P02). C'est ce qui
 * empêchait d'enregistrer les liens du profil, qui vivent dans une colonne
 * `jsonb` et qui sont envoyés comme un tableau d'objets.
 *
 * Une chaîne déjà au format JSON est laissée telle quelle : la re-sérialiser
 * doublerait l'encodage et stockerait un texte au lieu d'un document.
 */
function bindValue(table: RestTable, column: string, value: unknown): unknown {
  if (value === undefined || value === null) return null;
  const udt = table.columns.get(column)?.udt;
  if (udt !== "json" && udt !== "jsonb") return value;
  if (typeof value === "string") {
    try {
      JSON.parse(value);
      return value;
    } catch {
      return JSON.stringify(value);
    }
  }
  return JSON.stringify(value);
}

function mutationColumns(table: RestTable, rows: RestRow[]): string[] {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
    // L'e-mail vient du compte (déclencheur de la 118). Les formulaires le
    // joignent encore : on l'écarte au lieu de refuser tout l'enregistrement.
    .filter((column) => !(table.name === "users" && column === "email"));
  for (const column of columns) requireColumn(table, column);
  if (columns.length === 0) throw new RestError(400, "PGRST102", "no columns to write");
  return columns;
}

function onConflictColumns(table: RestTable, searchParams: URLSearchParams): string[] {
  const raw = searchParams.get("on_conflict");
  if (raw) {
    const columns = raw.split(",").map((c) => c.trim()).filter(Boolean);
    for (const column of columns) requireColumn(table, column);
    return columns;
  }
  if (table.primaryKey.length > 0) return table.primaryKey;
  throw new RestError(400, "PGRST102", `no primary key on "${table.name}" for upsert`);
}

function mutationRepresentationSql(
  schemaTables: Map<string, RestTable>,
  schemaForeignKeys: RestForeignKey[],
  table: RestTable,
  selection: Selection,
  mutationSql: string,
): string {
  const selectionSql = selectSql(schemaTables, schemaForeignKeys, table, selection);
  return (
    `with mutated as (${mutationSql} returning ${everyColumn(table)}) ` +
    `select ${selectionSql.select} from mutated b ${selectionSql.joins}`
  ).trim();
}

/**
 * Colonnes de texte libre soumises à la modération, par table.
 *
 * On ne modère pas les signalements (`reports.details`) : une victime doit
 * pouvoir citer l'insulte qu'elle signale. On ne modère pas non plus les
 * champs techniques (URL, chemins) — un faux positif y casserait une
 * publication légitime sans qu'aucun humain ne comprenne pourquoi.
 */
const MODERATED_FIELDS: Record<string, string[]> = {
  // Le code et les textes alternatifs ne sont pas modérés : un test, un
  // commentaire de code ou une variable peuvent contenir n'importe quel mot
  // sans être une insulte, et un faux positif sur un extrait de code est
  // plus coûteux qu'un terme laissé passer dans un bloc technique.
  posts: ["text"],
  comments: ["text"],
  direct_messages: ["text"],
  group_messages: ["text"],
  stories: ["caption"],
  users: ["prenom", "pseudo", "bio", "filiere"],
  projects: ["name", "description"],
  communities: ["name", "description"],
  groups: ["name", "description"],
  announcements: ["title", "body"],
};

/**
 * Applique la modération à une écriture, avant qu'elle atteigne la base.
 *
 * Un refus est un `422` explicite, sans révéler la règle exacte.
 */
export async function moderateWrite(
  table: Pick<RestTable, "name">,
  rows: RestRow[],
): Promise<PendingFlag[]> {
  const fields = MODERATED_FIELDS[table.name];
  if (!fields || fields.length === 0) return [];

  const domains = await blockedDomains().catch(() => []);
  const flags: PendingFlag[] = [];
  for (const row of rows) {
    for (const field of fields) {
      const value = row[field];
      if (typeof value !== "string" || value.trim().length === 0) continue;
      let result;
      try {
        result = await evaluateText(value);
      } catch {
        // Une panne de la modération ne doit pas arrêter une publication :
        // on préfère publier et journaliser l'absence de verdict.
        continue;
      }

      // Le blocage local est certain : inutile de consommer du quota IA.
      if (result.verdict === "block") {
        throw new RestError(
          422,
          "MODERATION_BLOCKED",
          "ce contenu contient un terme interdit. Reformule-le pour publier.",
          result.matches.map((match) => match.category).join(","),
        );
      }

      // Consensus externe : OpenAI (sécurité), Groq (politique) et
      // Cloudflare (second avis), uniquement si des clés existent. Sans
      // clé, `inspectWithEnsemble` rend une liste vide sans appel réseau.
      //
      // Les messages privés ne sortent pas par défaut : le filtre local
      // reste seul juge, sauf consentement explicite d'exploitation. Une
      // « modération ultime » qui envoie toutes les conversations à trois
      // fournisseurs n'est pas une modération, c'est une fuite.
      const privateTable = table.name === "direct_messages" || table.name === "group_messages";
      const ensemble = !privateTable || ensembleSettings().privateMessages
        ? await inspectWithEnsemble(value).catch(() => ({ findings: [], runs: [] }))
        : { findings: [], runs: [] };
      const immediate = firstBlockingFinding(ensemble.findings);
      if (immediate) {
        throw new RestError(
          422,
          "MODERATION_BLOCKED",
          "ce contenu demande une vérification avant publication.",
          immediate.category,
        );
      }

      const externalReview = ensemble.findings.filter(
        (finding) => (finding.score ?? 1) >= 0.45 && finding.severity !== "info",
      );
      if (result.verdict === "allow" && externalReview.length === 0) continue;

      // Un secret publié est déjà lu : il est refusé avant l'écriture.
      const links = inspectLinks(value, domains);
      const secrets = inspectSecrets(value);
      const criticalLink = links.findings.find((finding) => finding.severity === "critical");
      if (secrets.length > 0 || criticalLink) {
        throw new RestError(
          422,
          "MODERATION_BLOCKED",
          secrets.length > 0
            ? "ce texte contient un secret ou un jeton. Retire-le avant de publier."
            : "ce texte contient un lien bloqué par la modération.",
          secrets.length > 0 ? "secret" : criticalLink?.category,
        );
      }
      for (const finding of links.findings) {
        flags.push({
          table: table.name,
          field,
          targetId: typeof row.id === "string" ? row.id : null,
          severity: finding.severity,
          reason: finding.explanationCode,
          details: {
            engine: "link",
            category: finding.category,
            ...finding.evidence,
          },
        });
      }

      for (const finding of externalReview) {
        flags.push({
          table: table.name,
          field,
          targetId: typeof row.id === "string" ? row.id : null,
          severity: finding.severity,
          reason: finding.explanationCode,
          details: {
            engine: "ensemble",
            provider: finding.provider ?? "inconnu",
            category: finding.category,
            score: finding.score ?? null,
            ...finding.evidence,
          },
        });
      }

      if (result.verdict !== "allow") {
        flags.push({
          table: table.name,
          field,
          targetId: typeof row.id === "string" ? row.id : null,
          severity: result.severity,
          reason: result.reason ?? "terme à surveiller",
          details: {
            terms: result.matches.map((match) => match.term),
            categories: [...new Set(result.matches.map((match) => match.category))],
            author: typeof row.author_id === "string" ? row.author_id : null,
          },
        });
      }
    }
  }
  return flags;
}

export async function executeRest(input: RestInput): Promise<RestOutput> {
  const schema = await loadRestSchema();
  const table = requireTable(schema.tables, input.table);
  const method = input.method.toUpperCase();
  const selection = parseSelection(input.searchParams.get("select"));
  const filter: FilterContext = { table, values: [], clauses: [] };
  const where = whereSql(filter, input.searchParams);
  const countWanted = wantsCount(input.prefer);

  try {
    if (method === "GET" || method === "HEAD") {
      const selectionSql = selectSql(schema.tables, schema.foreignKeys, table, selection);
      const sql =
        `select ${selectionSql.select} from public.${quote(table.name)} b ` +
        `${selectionSql.joins} ${where} ${orderSql(table, input.searchParams)} ` +
        `${limitSql(input.searchParams)}`.trim();
      const rows = await readRows(input.query, sql, filter.values);
      const count = countWanted ? await countRows(input.query, table, where, filter.values) : null;
      const decoded = method === "HEAD" ? rows : await decodeRows(input, table.name, rows);
      return { rows: method === "HEAD" ? null : decoded, count, single: isSingle(input.accept) };
    }

    assertWritable(table);

    if (method === "POST") {
      const plaintextRows = bodyRows(input.body);
      const flags = await moderateWrite(table, plaintextRows);
      const rows = await encodeRows(input, table.name, plaintextRows);
      const columns = mutationColumns(table, rows);
      const values: unknown[] = [];
      const tuples = rows.map((row) => {
        const tuple = columns.map((column) => {
          values.push(bindValue(table, column, row[column]));
          return `$${values.length}`;
        });
        return `(${tuple.join(", ")})`;
      });
      const ignore = input.prefer.includes("resolution=ignore-duplicates");
      const merge = input.prefer.includes("resolution=merge-duplicates");
      const conflict = ignore || merge ? onConflictColumns(table, input.searchParams) : null;
      let conflictSql = "";
      if (ignore && conflict) {
        conflictSql = ` on conflict (${conflict.map(quote).join(", ")}) do nothing`;
      } else if (conflict) {
        const updates = columns
          .filter((column) => !conflict.includes(column))
          .map((column) => `${quote(column)} = excluded.${quote(column)}`);
        conflictSql = ` on conflict (${conflict.map(quote).join(", ")}) ${
          updates.length > 0 ? `do update set ${updates.join(", ")}` : "do nothing"
        }`;
      }
      /* L'analyse de politique a besoin de l'identifiant et de l'auteur.
         Sans `Prefer: return=representation`, l'insertion ne renvoyait rien :
         les constats n'étaient donc jamais rattachés. On demande les
         colonnes uniquement pour les tables analysées, et on ne les rend
         pas au client s'il n'a pas demandé de représentation. */
      const analyzeAfterWrite = table.name === "posts"
        || table.name === "comments"
        || table.name === "stories";
      const returning = analyzeAfterWrite && !wantsRepresentation(input.prefer)
        ? " returning b.*"
        : "";
      const mutationSql =
        `insert into public.${quote(table.name)} as b (${columns.map(quote).join(", ")}) ` +
        `values ${tuples.join(", ")}${conflictSql}`.trim();
      const sql = wantsRepresentation(input.prefer)
        ? mutationRepresentationSql(schema.tables, schema.foreignKeys, table, selection, mutationSql)
        : `${mutationSql}${returning}`;
      const inserted = wantsRepresentation(input.prefer) || analyzeAfterWrite
        ? await readRows(input.query, sql, values)
        : null;
      if (!wantsRepresentation(input.prefer) && !analyzeAfterWrite) {
        await readRows(input.query, sql, values);
      }
      await storeFlags(flags, inserted);
      await analyzeInserted(table.name, inserted);
      const decoded = wantsRepresentation(input.prefer)
        ? await decodeRows(input, table.name, inserted)
        : null;
      return { rows: decoded, count: null, single: isSingle(input.accept) };
    }

    if (method === "PATCH" || method === "PUT") {
      const [plaintextPatch] = bodyRows(input.body);
      const flags = await moderateWrite(table, [plaintextPatch]);
      const [patch] = await encodeRows(input, table.name, [plaintextPatch]);
      const columns = mutationColumns(table, [patch]);
      const values = [...filter.values];
      const set = columns.map((column) => {
        values.push(bindValue(table, column, patch[column]));
        return `${quote(column)} = $${values.length}`;
      });
      const mutationSql =
        `update public.${quote(table.name)} as b set ${set.join(", ")} ${where}`.trim();
      const sql = wantsRepresentation(input.prefer)
        ? mutationRepresentationSql(schema.tables, schema.foreignKeys, table, selection, mutationSql)
        : mutationSql;
      const updated = wantsRepresentation(input.prefer)
        ? await readRows(input.query, sql, values)
        : null;
      if (!wantsRepresentation(input.prefer)) await readRows(input.query, sql, values);
      await storeFlags(flags, updated);
      await analyzeInserted(table.name, updated);
      const decoded = wantsRepresentation(input.prefer)
        ? await decodeRows(input, table.name, updated)
        : null;
      return { rows: decoded, count: null, single: isSingle(input.accept) };
    }

    if (method === "DELETE") {
      const mutationSql = `delete from public.${quote(table.name)} as b ${where}`.trim();
      const sql = wantsRepresentation(input.prefer)
        ? mutationRepresentationSql(schema.tables, schema.foreignKeys, table, selection, mutationSql)
        : mutationSql;
      const deleted = wantsRepresentation(input.prefer)
        ? await readRows(input.query, sql, filter.values)
        : null;
      if (!wantsRepresentation(input.prefer)) await readRows(input.query, sql, filter.values);
      const decoded = wantsRepresentation(input.prefer)
        ? await decodeRows(input, table.name, deleted)
        : null;
      return { rows: decoded, count: null, single: isSingle(input.accept) };
    }

    throw new RestError(405, "PGRST105", `method ${method} not allowed`);
  } catch (error) {
    throw mapError(error);
  }
}

export async function executeRpc(
  name: string,
  body: unknown,
  query: RestQuery,
): Promise<RestOutput> {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new RestError(400, "PGRST202", "nom de fonction invalide");
  }
  const args = body && typeof body === "object" ? (body as Record<string, unknown>) : {};

  /*
   * Chaque fonction est appelée avec ses arguments typés, jamais par
   * concaténation. Une liste ouverte transformerait la route REST en
   * exécuteur de n'importe quelle fonction `security definer` : c'est
   * exactement la porte que le proxy doit garder fermée.
   */
  try {
    if (name === "search_posts") {
      const q = typeof args.q === "string" ? args.q.slice(0, 200) : "";
      const limRaw = typeof args.lim === "number" ? args.lim : 20;
      const lim = Number.isFinite(limRaw) ? Math.min(Math.max(Math.trunc(limRaw), 1), 50) : 20;
      const rows = await query<RestRow>(
        "select * from public.search_posts($1, $2)",
        [q, lim],
      );
      // Le vecteur est un détail d'indexation, pas une donnée d'API. Le
      // retirer évite de gonfler chaque réponse et de divulguer la
      // tokenisation interne.
      return {
        rows: rows.map(({ search_vector: _vector, ...row }) => row),
        count: null,
        single: false,
      };
    }

    if (name === "admin_search_accounts") {
      const term = typeof args.term === "string" ? args.term : "";
      const rows = await query<RestRow>(
        "select * from public.admin_search_accounts($1)",
        [term],
      );
      return { rows, count: null, single: false };
    }

    // Tout ce qu'une salle en direct relit, en une requête (migration 123).
    // `security invoker` : les politiques de l'appelant s'appliquent.
    if (name === "live_pulse") {
      const live = typeof args.live === "string" && /^[0-9a-f-]{36}$/i.test(args.live) ? args.live : null;
      if (!live) throw new RestError(400, "PGRST202", "direct inconnu");
      const since = typeof args.since === "string" && Number.isFinite(Date.parse(args.since)) ? args.since : null;
      const sig = typeof args.sig === "string" ? args.sig.slice(0, 32) : "";
      const rows = await query<RestRow>(
        "select public.live_pulse($1::uuid, $2::timestamptz, $3, $4) as pulse",
        [live, since, sig, args.beat === true],
      );
      return { rows, count: null, single: false };
    }

    const known = functionCall(name, args);
    if (known) return { rows: await query<RestRow>(known.sql, known.values), count: null, single: false };
  } catch (error) {
    throw mapError(error);
  }

  throw new RestError(404, "PGRST202", `function public.${name} does not exist`);
}
