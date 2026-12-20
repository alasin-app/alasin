// SPDX-License-Identifier: MIT
//
// Access through an organisation team (#505): with `github.team` set, the
// team's active members may use the site, and nobody else. Membership is asked
// with a token of the GitHub App's installation on the organisation (Members:
// read), not with the user's token: a user's token can't tell "not a member"
// from "can't see the team", and the app's answer can tell a missing
// permission from a member who isn't one.

import type { AlasinConfig } from "../../shared/config/schema";
import { appJwt } from "./installation";

/** A yes or no; "unknown" when GitHub can't tell now; "misconfigured" when the team or the app's permission is missing. */
export type TeamAnswer = "member" | "not_member" | "unknown" | "misconfigured";

const API = "https://api.github.com";
const baseHeaders = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Alasin" };

/** Thrown when the installation's token can't be had for a reason only an admin can fix. */
export class TeamSetupError extends Error {}

interface Kept {
  token: string;
  expires: number;
}

/** Installation tokens by organisation, kept in this isolate's memory (never in KV) until 5 minutes before they expire. */
const tokens = new Map<string, Kept>();

/** For tests. */
export function forgetTeamTokens(): void {
  tokens.clear();
}

/** A token of the app's installation on the organisation, with Members: read and nothing else. */
async function orgToken(config: AlasinConfig, privateKey: string): Promise<string> {
  const org = config.github.owner;
  const key = `${config.github.app_id}:${org.toLowerCase()}`;
  const kept = tokens.get(key);
  if (kept && kept.expires - 5 * 60 * 1000 > Date.now()) return kept.token;
  const jwt = await appJwt(config.github.app_id, privateKey);
  const headers = { ...baseHeaders, Authorization: `Bearer ${jwt}` };
  const found = await fetch(`${API}/orgs/${encodeURIComponent(org)}/installation`, { headers });
  if (found.status === 404) throw new TeamSetupError(`the GitHub App isn't installed on the organisation ${org}`);
  if (!found.ok) throw new Error(`finding the app's installation on ${org} returned ${found.status}`);
  const { id } = (await found.json()) as { id: number };
  const res = await fetch(`${API}/app/installations/${id}/access_tokens`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ permissions: { members: "read" } }),
  });
  // 422: the installation hasn't been granted Members: read.
  if (res.status === 422 || res.status === 403) throw new TeamSetupError(`the GitHub App's installation on ${org} doesn't have the organisation permission Members: read`);
  if (!res.ok) throw new Error(`creating an installation token returned ${res.status}`);
  const data = (await res.json()) as { token: string; expires_at?: string };
  const expires = data.expires_at ? Date.parse(data.expires_at) : Date.now() + 60 * 60 * 1000;
  tokens.set(key, { token: data.token, expires });
  return data.token;
}

const teamPath = (config: AlasinConfig) => `${API}/orgs/${encodeURIComponent(config.github.owner)}/teams/${encodeURIComponent(config.github.team!)}`;

/** Whether `login` is an active member (or maintainer) of the site's team. Never throws. */
export async function teamMembership(config: AlasinConfig, privateKey: string, login: string): Promise<{ answer: TeamAnswer; reason?: string }> {
  try {
    const token = await orgToken(config, privateKey);
    const headers = { ...baseHeaders, Authorization: `Bearer ${token}` };
    const res = await fetch(`${teamPath(config)}/memberships/${encodeURIComponent(login)}`, { headers });
    if (res.ok) {
      // "pending": invited, not yet accepted.
      const { state } = (await res.json()) as { state?: string };
      return { answer: state === "active" ? "member" : "not_member" };
    }
    if (res.status === 403) return { answer: "misconfigured", reason: "the GitHub App can't read the team's members (Members: read)" };
    if (res.status !== 404) return { answer: "unknown" };
    // 404: not a member, or no such team.
    const team = await fetch(teamPath(config), { headers });
    if (team.status === 404) return { answer: "misconfigured", reason: `the organisation ${config.github.owner} has no team ${config.github.team}` };
    return { answer: team.ok ? "not_member" : "unknown" };
  } catch (err) {
    if (err instanceof TeamSetupError) return { answer: "misconfigured", reason: err.message };
    return { answer: "unknown" };
  }
}

/** The team's active members (people, not bots), or null if GitHub can't tell. */
export async function teamMembers(config: AlasinConfig, privateKey: string): Promise<{ login: string; id: number }[] | null> {
  try {
    const token = await orgToken(config, privateKey);
    const headers = { ...baseHeaders, Authorization: `Bearer ${token}` };
    const list: { login: string; id: number }[] = [];
    for (let page = 1; page <= 10; page++) {
      const res = await fetch(`${teamPath(config)}/members?per_page=100&page=${page}`, { headers });
      if (!res.ok) return null;
      const batch = (await res.json()) as { login: string; id: number; type?: string }[];
      list.push(...batch.filter((u) => u.type !== "Bot").map((u) => ({ login: u.login, id: u.id })));
      if (batch.length < 100) break;
    }
    return list;
  } catch {
    return null;
  }
}

/** The logins of the team's maintainers, or an empty set if GitHub can't tell. */
export async function teamMaintainers(config: AlasinConfig, privateKey: string): Promise<Set<string>> {
  try {
    const token = await orgToken(config, privateKey);
    const res = await fetch(`${teamPath(config)}/members?role=maintainer&per_page=100`, { headers: { ...baseHeaders, Authorization: `Bearer ${token}` } });
    if (!res.ok) return new Set();
    return new Set(((await res.json()) as { login: string }[]).map((u) => u.login));
  } catch {
    return new Set();
  }
}

/** The team's members page on GitHub, where people are added and removed. */
export const teamUrl = (config: AlasinConfig) => `https://github.com/orgs/${config.github.owner}/teams/${config.github.team}/members`;
