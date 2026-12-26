/**
 * Les lectures GitHub, côté navigateur.
 *
 * Chaque fonction appelle une route `/api/github/*` et rend soit une
 * donnée, soit un code d'erreur fermé. On ne jette pas : un dépôt privé,
 * un jeton expiré ou une panne réseau finissent tous par un message à
 * l'écran, jamais par une promesse rejetée qui viderait la page.
 */

import { usingDemoData } from "@/lib/api/client";
import {
  demoBranches,
  demoCommits,
  demoFile,
  demoRepoDetail,
  demoTree,
  isDemoRepo,
} from "@/lib/github/demo";
import type {
  GithubBranchSummary,
  GithubCommitSummary,
  GithubFileContent,
  GithubRepoDetail,
  GithubTreeEntry,
} from "@/lib/types";

export type GithubReadError =
  | "unconfigured"
  | "no-token"
  | "no-scope"
  | "not-found"
  | "api";

/** Le remède de chaque échec : se reconnecter, ou réessayer. */
export const GITHUB_ERROR_TEXT: Record<GithubReadError, string> = {
  unconfigured: "GitHub n'est pas configuré sur cette instance.",
  "no-token": "Connecte GitHub depuis ton profil pour voir tes dépôts.",
  "no-scope": "Le jeton GitHub n'a pas les droits nécessaires. Reconnecte-toi depuis ton profil.",
  "not-found": "Introuvable : le dépôt est privé, ou n'existe plus.",
  api: "GitHub n'a pas répondu comme prévu. Réessayez.",
};

export interface ReadResult<T> {
  data: T | null;
  error: GithubReadError | null;
}

async function read<T>(url: string): Promise<ReadResult<T>> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    const body = (await res.json().catch(() => null)) as
      | (T & { error?: string })
      | { error?: string }
      | null;

    if (!res.ok) {
      const code = (body as { error?: string } | null)?.error;
      return { data: null, error: (code as GithubReadError) ?? "api" };
    }

    return { data: (body as T) ?? null, error: null };
  } catch {
    return { data: null, error: "api" };
  }
}

const pair = (owner: string, repo: string) =>
  `owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`;

export async function fetchRepoDetail(owner: string, repo: string): Promise<ReadResult<GithubRepoDetail>> {
  if (usingDemoData()) {
    const detail = demoRepoDetail(owner, repo);
    return detail
      ? { data: detail, error: null }
      : { data: null, error: isDemoRepo(owner, repo) ? "api" : "not-found" };
  }
  return read<GithubRepoDetail>(`/api/github/repo?${pair(owner, repo)}`);
}

export async function fetchRepoTree(
  owner: string,
  repo: string,
  ref: string,
): Promise<ReadResult<{ entries: GithubTreeEntry[]; truncated: boolean }>> {
  if (usingDemoData()) {
    const entries = demoTree(owner, repo);
    return entries
      ? { data: { entries, truncated: false }, error: null }
      : { data: null, error: "not-found" };
  }
  const q = ref ? `&ref=${encodeURIComponent(ref)}` : "";
  return read(`/api/github/tree?${pair(owner, repo)}${q}`);
}

export async function fetchRepoFile(
  owner: string,
  repo: string,
  path: string,
  ref: string,
): Promise<ReadResult<GithubFileContent>> {
  if (usingDemoData()) {
    const content = demoFile(owner, repo, path);
    return content
      ? { data: content, error: null }
      : { data: null, error: "not-found" };
  }
  const q = ref ? `&ref=${encodeURIComponent(ref)}` : "";
  return read(`/api/github/file?${pair(owner, repo)}&path=${encodeURIComponent(path)}${q}`);
}

export async function fetchRepoCommits(
  owner: string,
  repo: string,
  ref: string,
  perPage = 30,
): Promise<ReadResult<{ commits: GithubCommitSummary[] }>> {
  if (usingDemoData()) {
    const commits = demoCommits(owner, repo);
    return commits
      ? { data: { commits }, error: null }
      : { data: null, error: "not-found" };
  }
  const q = ref ? `&ref=${encodeURIComponent(ref)}` : "";
  return read(`/api/github/commits?${pair(owner, repo)}&per_page=${perPage}${q}`);
}

export function fetchRepoBranches(
  owner: string,
  repo: string,
): Promise<ReadResult<{ branches: GithubBranchSummary[] }>> {
  if (usingDemoData()) {
    const branches = demoBranches(owner, repo);
    return Promise.resolve(
      branches
        ? { data: { branches }, error: null }
        : { data: null, error: "not-found" },
    );
  }
  return read(`/api/github/branches?${pair(owner, repo)}`);
}
