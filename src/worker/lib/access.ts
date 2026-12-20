// SPDX-License-Identifier: MIT
//
// Who may use the deployment: everyone with write access to the site
// repository on GitHub (write, maintain or admin). Adding or removing a
// collaborator on GitHub is enough; nothing in Alasin's configuration changes.
// With `github.team` set, the team's members instead, and nobody else (#505;
// team.ts).

import type { AlasinConfig } from "../../shared/config/schema";
import { teamMembers, teamMembership } from "./team";

/** What the Worker needs to check access: KV for the kept lists, the app's key for team checks. */
export interface AccessEnv {
  KV: KVNamespace;
  GITHUB_APP_PRIVATE_KEY: string;
}

export type RepoPermission = "admin" | "maintain" | "write" | "triage" | "read" | "none";

const WRITE: RepoPermission[] = ["admin", "maintain", "write"];
export const canWrite = (p: RepoPermission | null): boolean => p !== null && WRITE.includes(p);

const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "Alasin",
});

/** A user's permission on the site repository; "none" if they have no access, null if GitHub can't tell now. */
export async function repoPermission(token: string, config: AlasinConfig, login: string): Promise<RepoPermission | null> {
  const { owner, repo } = config.github;
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/collaborators/${encodeURIComponent(login)}/permission`, { headers: headers(token) });
    if (res.status === 404 || res.status === 403) return "none";
    if (!res.ok) return null;
    const data = (await res.json()) as { permission?: RepoPermission; role_name?: string };
    // role_name tells maintain and triage apart from write and read.
    const role = data.role_name as RepoPermission | undefined;
    return role && ["admin", "maintain", "write", "triage", "read"].includes(role) ? role : (data.permission ?? null);
  } catch {
    return null;
  }
}

/** "unknown": GitHub can't tell now. "misconfigured": the team or the app's permission is missing; an admin must fix it. */
export type SiteAccess = "allowed" | "denied" | "unknown" | "misconfigured";

/**
 * Whether `login` may use the site: a member of its team when it has one
 * (write access alone isn't enough then), otherwise write access to its
 * repository, asked with the user's token.
 */
export async function accessToSite(env: AccessEnv, token: string, config: AlasinConfig, login: string): Promise<{ access: SiteAccess; reason?: string }> {
  if (config.github.team) {
    const { answer, reason } = await teamMembership(config, env.GITHUB_APP_PRIVATE_KEY, login);
    const access = ({ member: "allowed", not_member: "denied", unknown: "unknown", misconfigured: "misconfigured" } as const)[answer];
    return reason ? { access, reason } : { access };
  }
  const permission = await repoPermission(token, config, login);
  return { access: permission === null ? "unknown" : canWrite(permission) ? "allowed" : "denied" };
}

export interface Member {
  login: string;
  id: number;
}

const CACHE_SECONDS = 600;

const cacheKey = (config: AlasinConfig) =>
  config.github.team ? `team:${config.github.owner}/${config.github.team}` : `collaborators:${config.github.owner}/${config.github.repo}`;

/**
 * Who can log in: the team's members when the site has a team, otherwise the
 * repository's collaborators with write access (asked with the signed-in
 * user's token); kept in KV for 10 minutes. Read from
 * GitHub again when `fresh`, or when the kept list lacks `includes` (a user
 * whose sign-in proved write access: someone who has just accepted an
 * invitation).
 */
export async function members(env: AccessEnv, token: string, config: AlasinConfig, opts: { fresh?: boolean; includes?: number } = {}): Promise<Member[]> {
  const { owner, repo } = config.github;
  const key = cacheKey(config);
  const kv = env.KV;
  const kept = opts.fresh ? null : await kv.get(key);
  if (kept) {
    const list = JSON.parse(kept) as Member[];
    if (opts.includes === undefined || list.some((m) => m.id === opts.includes)) return list;
  }
  if (config.github.team) {
    const team = await teamMembers(config, env.GITHUB_APP_PRIVATE_KEY);
    // GitHub can't tell now: an empty list, not kept.
    if (!team) return kept ? (JSON.parse(kept) as Member[]) : [];
    await kv.put(key, JSON.stringify(team), { expirationTtl: CACHE_SECONDS });
    return team;
  }
  const list: Member[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/collaborators?permission=push&per_page=100&page=${page}`, { headers: headers(token) });
    if (!res.ok) break;
    const batch = (await res.json()) as { login: string; id: number; type?: string }[];
    list.push(...batch.filter((u) => u.type !== "Bot").map((u) => ({ login: u.login, id: u.id })));
    if (batch.length < 100) break;
  }
  await kv.put(key, JSON.stringify(list), { expirationTtl: CACHE_SECONDS });
  return list;
}

/** After a sign-in with write access: drops a kept list without that user, so everyone's next read is fresh. */
export async function forgetMembersWithout(kv: KVNamespace, config: AlasinConfig, id: number): Promise<void> {
  const kept = await kv.get(cacheKey(config));
  if (kept && !(JSON.parse(kept) as Member[]).some((m) => m.id === id)) await kv.delete(cacheKey(config));
}
