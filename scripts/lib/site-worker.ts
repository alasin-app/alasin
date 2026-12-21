// SPDX-License-Identifier: MIT
// The site's Worker: created with a placeholder page, given its production
// domain, and connected to the site repository with Cloudflare Workers Builds
// (main deploys production; every other branch uploads a preview version, so
// the dev branch is the dev site). Each step skips what's already there.

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accountId, buildsToken, cloudflareApi, zoneFor } from "./cloudflare-api";
import { adoptable, BUILD_TOKEN_NAME, BUILD_TRIGGERS, type BuildToken, onOldRegistration, registrationsOf, samePaths } from "./create-site";
import { capture } from "./proc";

/** Creates the Worker with a one-page placeholder, until its first build replaces it. */
export function createPlaceholderWorker(name: string) {
  const dir = mkdtempSync(join(tmpdir(), "alasin-site-worker-"));
  try {
    writeFileSync(join(dir, "index.html"), "<!doctype html><meta charset=utf-8><title>Building…</title><p>The site is being built.</p>\n");
    const r = capture("wrangler", ["deploy", "--cwd", dir, "--name", name, "--assets", dir, "--compatibility-date", "2026-10-01"]);
    if (r.code !== 0) throw new Error(`wrangler deploy ${name} failed:\n${(r.stderr || r.stdout).slice(-2000)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Serves the Worker on a custom domain (production). */
export async function attachDomain(worker: string, hostname: string) {
  const zone = await zoneFor(hostname);
  if (!zone) throw new Error(`${hostname}: none of its zones is in this Cloudflare account`);
  await cloudflareApi(`/accounts/${accountId()}/workers/domains`, { method: "PUT", body: { environment: "production", hostname, service: worker, zone_id: zone.id } });
}

/**
 * The Worker's tag, which the Builds API names it by. Read with Wrangler's
 * login: the Workers Builds token may not be allowed to list Workers, and
 * then gets an empty list rather than an error.
 */
async function workerTag(worker: string): Promise<string> {
  const scripts = await cloudflareApi<{ id: string; tag: string }[]>(`/accounts/${accountId()}/workers/scripts`);
  const tag = scripts.find((s) => s.id === worker)?.tag;
  if (!tag) throw new Error(`Worker ${worker} not found in the account`);
  return tag;
}

interface Trigger {
  trigger_uuid: string;
  trigger_name: string;
  branch_includes: string[];
  branch_excludes: string[];
  path_includes?: string[];
  path_excludes?: string[];
  build_token_uuid?: string;
}

/** The Builds API, with CLOUDFLARE_BUILDS_TOKEN, on this account. */
function buildsApi() {
  const token = buildsToken();
  const acc = accountId();
  return <T>(path: string, init: { method?: string; body?: unknown } = {}) => cloudflareApi<T>(`/accounts/${acc}${path}`, { ...init, token });
}

/** CLOUDFLARE_BUILDS_TOKEN's own id, and when it expires (if it does). */
async function tokenIdentity(): Promise<{ id: string; expiresOn?: string }> {
  const r = await cloudflareApi<{ id: string; status: string; expires_on?: string }>("/user/tokens/verify", { token: buildsToken() });
  if (r.status !== "active") throw new Error(`CLOUDFLARE_BUILDS_TOKEN is ${r.status}: roll or recreate it (My Profile → API Tokens).`);
  return { id: r.id, ...(r.expires_on ? { expiresOn: r.expires_on } : {}) };
}

/** Registers CLOUDFLARE_BUILDS_TOKEN as a build token: the builds deploy with it. */
async function register(api: ReturnType<typeof buildsApi>, id: string): Promise<BuildToken> {
  return api<BuildToken>("/builds/tokens", {
    method: "POST",
    body: { build_token_name: BUILD_TOKEN_NAME, build_token_secret: buildsToken(), cloudflare_token_id: id },
  });
}

/**
 * The build token the site's builds deploy with: CLOUDFLARE_BUILDS_TOKEN
 * itself, registered once for the account (#308). `expiresOn`: the token's
 * expiry, if it has one (the builds stop deploying then).
 */
export async function buildTokenRegistration(): Promise<{ buildToken: BuildToken; registered: boolean; expiresOn?: string }> {
  const api = buildsApi();
  const { id, expiresOn } = await tokenIdentity();
  const own = registrationsOf(await api<BuildToken[]>("/builds/tokens"), id);
  const extra = expiresOn ? { expiresOn } : {};
  if (own.length) return { buildToken: own[0]!, registered: false, ...extra };
  return { buildToken: await register(api, id), registered: true, ...extra };
}

/** One trigger rotation would switch, with the Worker it builds and the build token it uses now. */
export interface TriggerSwitch {
  worker: string;
  trigger: Trigger;
  from: string;
}

export interface RotationPlan {
  tokenId: string;
  expiresOn?: string;
  /** The account's build tokens before the rotation. */
  tokens: BuildToken[];
  /** The registrations of CLOUDFLARE_BUILDS_TOKEN: deleted once their triggers are switched. */
  old: BuildToken[];
  /** Triggers on an old registration: always switched. */
  switch: TriggerSwitch[];
  /** create-site's triggers (by name) on another build token: switched only if the user agrees. */
  adopt: TriggerSwitch[];
  /** Build tokens other Workers' triggers still use. */
  inUse: Set<string>;
}

/**
 * What --rotate-build-token would do, changing nothing: after
 * CLOUDFLARE_BUILDS_TOKEN was rolled (or the first time it's used), the
 * triggers to switch to a new registration of its value, and the old
 * registrations to delete.
 */
export async function planRotation(): Promise<RotationPlan> {
  const api = buildsApi();
  const { id, expiresOn } = await tokenIdentity();
  const tokens = await api<BuildToken[]>("/builds/tokens");
  const old = registrationsOf(tokens, id);
  const oldIds = old.map((t) => t.build_token_uuid);
  const label = (uuid?: string) => tokens.find((t) => t.build_token_uuid === uuid)?.build_token_name || uuid || "none";
  const plan: RotationPlan = { tokenId: id, ...(expiresOn ? { expiresOn } : {}), tokens, old, switch: [], adopt: [], inUse: new Set() };
  // Wrangler's login lists the Workers: the Builds token may not be allowed to.
  const scripts = await cloudflareApi<{ id: string; tag: string }[]>(`/accounts/${accountId()}/workers/scripts`);
  for (const s of scripts) {
    const triggers = await api<Trigger[]>(`/builds/workers/${s.tag}/triggers`).catch(() => [] as Trigger[]);
    const mine = onOldRegistration(triggers, oldIds);
    const theirs = adoptable(triggers, oldIds);
    plan.switch.push(...mine.map((trigger) => ({ worker: s.id, trigger, from: label(trigger.build_token_uuid) })));
    plan.adopt.push(...theirs.map((trigger) => ({ worker: s.id, trigger, from: label(trigger.build_token_uuid) })));
    for (const t of triggers) if (t.build_token_uuid && !mine.includes(t) && !theirs.includes(t)) plan.inUse.add(t.build_token_uuid);
  }
  return plan;
}

/**
 * Carries out a rotation plan: registers CLOUDFLARE_BUILDS_TOKEN's value,
 * switches the plan's triggers (and the adoptable ones, if `adopt`) to it,
 * then deletes the old registrations, so a rolled-away value is stored
 * nowhere. If registering fails, nothing has changed. Returns the build
 * tokens no trigger uses any more (for the user to delete; never deleted here).
 */
export async function rotateBuildToken(plan: RotationPlan, adopt: boolean): Promise<{ unused: string[] }> {
  const api = buildsApi();
  const fresh = await register(api, plan.tokenId);
  const switches = [...plan.switch, ...(adopt ? plan.adopt : [])];
  for (const { trigger: t } of switches) {
    await api(`/builds/triggers/${t.trigger_uuid}`, {
      method: "PATCH",
      body: { build_token_uuid: fresh.build_token_uuid, path_includes: t.path_includes?.length ? t.path_includes : ["*"], path_excludes: t.path_excludes ?? [] },
    });
  }
  for (const t of plan.old) await api(`/builds/tokens/${t.build_token_uuid}`, { method: "DELETE" });
  const inUse = new Set(plan.inUse);
  if (!adopt) for (const a of plan.adopt) if (a.trigger.build_token_uuid) inUse.add(a.trigger.build_token_uuid);
  const oldIds = plan.old.map((t) => t.build_token_uuid);
  const unused = plan.tokens.filter((t) => !oldIds.includes(t.build_token_uuid) && !inUse.has(t.build_token_uuid)).map((t) => t.build_token_name || t.build_token_uuid);
  return { unused };
}

/**
 * Connects the repository to the Worker with Workers Builds and starts the
 * first builds (main, and dev for the dev site). Returns the started builds.
 * The builds deploy with `buildToken` (see buildTokenRegistration); existing
 * triggers are switched to it.
 * `pathExcludes`: the folders whose changes alone don't start a build (#530).
 */
export async function connectBuilds(
  worker: string,
  repository: string,
  pathExcludes: string[],
  buildToken: BuildToken,
): Promise<{ branch: string; build: string }[]> {
  const api = buildsApi();

  const gh = spawnSync("gh", ["api", `repos/${repository}`, "--jq", "[.id, .owner.id, .owner.login, .owner.type, .name] | @tsv"], { encoding: "utf8" });
  if (gh.status !== 0) throw new Error(`GitHub: ${repository} can't be read (gh auth login)`);
  const [repoId, ownerId, owner, ownerType, repo] = gh.stdout.trim().split("\t");

  let connection: { repo_connection_uuid: string };
  try {
    connection = await api("/builds/repos/connections", {
      method: "PUT",
      body: { provider_type: "github", provider_account_id: ownerId, provider_account_name: owner, repo_id: repoId, repo_name: repo },
    });
  } catch (err) {
    const message = (err as Error).message;
    // The Builds API answers "Invalid token" for account-owned tokens; it needs a user token.
    const hint = /invalid token|authentication|unauthori[sz]ed|forbidden|\b10000\b/i.test(message)
      ? "The token isn't accepted: Workers Builds needs a user API token, made under My Profile → API Tokens (not Manage Account → API Tokens), with Workers CI · Edit and Workers · Metadata Read-only."
      : `Cloudflare's GitHub app must be installed on ${owner}, the repository's owner, and see ${repository}. ` +
        `Check under ${ownerType === "Organization" ? `https://github.com/organizations/${owner}/settings/installations` : "https://github.com/settings/installations"} → Cloudflare Workers and Pages → Configure → Repository access. ` +
        `If it isn't listed there, install it on ${owner}: in the Cloudflare dashboard, Workers & Pages → Create → Import a repository → GitHub, and pick ${owner} when GitHub asks where to install it.`;
    throw new Error(`${message}\n${hint}`, { cause: err });
  }

  const tag = await workerTag(worker);

  const existing = await api<Trigger[]>(`/builds/workers/${tag}/triggers`).catch(() => [] as Trigger[]);
  const started: { branch: string; build: string }[] = [];
  for (const t of BUILD_TRIGGERS) {
    let trigger = existing.find((e) => e.trigger_name === t.trigger_name);
    if (trigger && (trigger.build_token_uuid !== buildToken.build_token_uuid || !samePaths(trigger.path_excludes, pathExcludes))) {
      trigger = await api<Trigger>(`/builds/triggers/${trigger.trigger_uuid}`, {
        method: "PATCH",
        body: { build_token_uuid: buildToken.build_token_uuid, path_includes: trigger.path_includes?.length ? trigger.path_includes : ["*"], path_excludes: pathExcludes },
      });
    }
    trigger ??= await api<Trigger>("/builds/triggers", {
      method: "POST",
      body: {
        external_script_id: tag,
        repo_connection_uuid: connection.repo_connection_uuid,
        build_token_uuid: buildToken.build_token_uuid,
        trigger_name: t.trigger_name,
        // The build itself is in wrangler.jsonc (scripts/build.sh), so Wrangler runs it before deploying.
        build_command: "",
        deploy_command: t.deploy_command,
        root_directory: "/",
        branch_includes: t.branch_includes,
        branch_excludes: t.branch_excludes,
        path_includes: ["*"],
        path_excludes: pathExcludes,
      },
    });
    const build = await api<{ build_uuid: string }>(`/builds/triggers/${trigger.trigger_uuid}/builds`, { method: "POST", body: { branch: t.branch } });
    started.push({ branch: t.branch, build: build.build_uuid });
  }
  return started;
}

/**
 * Sets the exclude paths of the site Worker's build triggers (#530), for a
 * site connected before create-site set them. Changes only the paths, and
 * starts no build. Returns the names of the triggers it changed.
 */
export async function setBuildPathExcludes(worker: string, pathExcludes: string[]): Promise<string[]> {
  const api = buildsApi();
  const tag = await workerTag(worker);
  const existing = await api<Trigger[]>(`/builds/workers/${tag}/triggers`);
  const changed: string[] = [];
  for (const t of BUILD_TRIGGERS) {
    const trigger = existing.find((e) => e.trigger_name === t.trigger_name);
    if (!trigger || samePaths(trigger.path_excludes, pathExcludes)) continue;
    await api(`/builds/triggers/${trigger.trigger_uuid}`, {
      method: "PATCH",
      body: { path_includes: trigger.path_includes?.length ? trigger.path_includes : ["*"], path_excludes: pathExcludes },
    });
    changed.push(t.trigger_name);
  }
  return changed;
}
