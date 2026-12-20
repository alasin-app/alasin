// SPDX-License-Identifier: MIT
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { vi } from "vitest";
import { createApp } from "../../src/worker/app";
import type { Env } from "../../src/worker/env";
import { APP_URL } from "../fixtures";
import { FakeRepo } from "./fake-repo";

const app = createApp();

export const fakeAssets: Fetcher = {
  fetch: async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname === "/assets/app.js") return new Response("console.log(1)", { headers: { "Content-Type": "text/javascript" } });
    // Like Workers static assets in SPA mode: unknown paths get the app page.
    return new Response(
      '<!doctype html><html><head><title>x</title><meta name="theme-color" content="#000000"></head><body></body></html>',
      { headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  },
  connect: () => {
    throw new Error("not supported");
  },
} as unknown as Fetcher;

let ipCounter = 0;
/** A fresh client IP, so rate limits from one test don't affect another. */
export function freshIp(): string {
  ipCounter++;
  return `198.51.100.${ipCounter % 250}`;
}

/** Overrides for every call (e.g. a deployment with sites), until reset with useEnv({}). */
let defaultOverrides: Partial<Env> = {};
export function useEnv(overrides: Partial<Env>): void {
  defaultOverrides = overrides;
}

export async function call(
  path: string,
  init: RequestInit & { cookie?: string; ip?: string } = {},
  envOverrides: Partial<Env> = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("Cookie", init.cookie);
  headers.set("CF-Connecting-IP", init.ip ?? "192.0.2.1");
  const url = path.startsWith("http") ? path : `${APP_URL}${path}`;
  const ctx = createExecutionContext();
  const res = await app.fetch(new Request(url, { ...init, headers, redirect: "manual" }), { ...env, ASSETS: fakeAssets, ...defaultOverrides, ...envOverrides }, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

/** Headers for a valid state-changing request. */
export function mutating(cookie: string, body?: unknown): RequestInit & { cookie: string } {
  return {
    method: "POST",
    cookie,
    headers: { "X-Alasin": "1", Origin: APP_URL, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
}

export interface FakeGitHub {
  tokenRequests: Record<string, string>[];
  revoked: string[];
  /** URLs of avatar requests, in order. */
  avatars: string[];
  /** Users by access token. */
  users: Map<string, { id: number; login: string; name: string | null }>;
  nextTokens: { access_token: string; expires_in?: number; refresh_token?: string; refresh_token_expires_in?: number }[];
  failRefresh: boolean;
  /** Public profile names by user ID (GET /user/:id). */
  profiles: Map<number, string | null>;
  /** The site repository (owner/name/branch from the test config). */
  repo: FakeRepo;
  /** More site repositories, for deployments with sites (REST only; GraphQL goes to `repo`). */
  others: FakeRepo[];
  /** The organisation owning the repositories, for sites with a team (#505). */
  org: FakeOrg;
}

export interface FakeOrg {
  /** Whether the app is installed on the organisation. */
  installed: boolean;
  /** Whether the installation has the organisation permission Members: read. */
  membersRead: boolean;
  /** Teams by slug: their members by login. */
  teams: Map<string, Map<string, { id: number; role: "member" | "maintainer"; state: "active" | "pending" }>>;
  /** Installation tokens created. */
  tokens: number;
  /** Answer every team request with this status (e.g. 502), when set. */
  failWith?: number;
}

const ORG_TOKEN = "ghs_orginstallationtoken00";

/** Replaces global fetch with a fake GitHub (OAuth, /user, token revocation, avatars). */
export function fakeGitHub(): FakeGitHub {
  const gh: FakeGitHub = {
    tokenRequests: [],
    revoked: [],
    avatars: [],
    users: new Map(),
    nextTokens: [],
    failRefresh: false,
    profiles: new Map(),
    repo: new FakeRepo("example-owner", "example-site", "main"),
    others: [],
    org: { installed: true, membersRead: true, teams: new Map(), tokens: 0 },
  };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (url.href === "https://github.com/login/oauth/access_token" && req.method === "POST") {
      const body = (await req.json()) as Record<string, string>;
      gh.tokenRequests.push(body);
      if (body.grant_type === "refresh_token" && gh.failRefresh) return Response.json({ error: "bad_refresh_token" });
      const next = gh.nextTokens.shift();
      if (!next) return Response.json({ error: "bad_verification_code" });
      return Response.json({ token_type: "bearer", ...next });
    }
    if (url.href === "https://api.github.com/user") {
      const token = req.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
      const user = gh.users.get(token);
      return user ? Response.json(user) : new Response("{}", { status: 401 });
    }
    const profile = /^\/user\/(\d+)$/.exec(url.pathname);
    if (url.hostname === "api.github.com" && profile) {
      const id = Number(profile[1]);
      return gh.profiles.has(id) ? Response.json({ id, name: gh.profiles.get(id) }) : new Response("{}", { status: 404 });
    }
    if (url.pathname.startsWith("/applications/") && req.method === "DELETE") {
      gh.revoked.push(((await req.json()) as { access_token: string }).access_token);
      return new Response(null, { status: 204 });
    }
    if (url.hostname === "avatars.githubusercontent.com") {
      gh.avatars.push(url.href);
      return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), { headers: { "Content-Type": "image/png", "Content-Length": "4", ETag: '"avatar-v1"' } });
    }
    const org = await orgResponse(gh.org, req, url);
    if (org) return org;
    for (const repo of [gh.repo, ...gh.others]) {
      const repoResponse = await repo.handle(req);
      if (repoResponse) return repoResponse;
    }
    throw new Error(`unexpected fetch in test: ${req.method} ${url.href}`);
  });
  return gh;
}

/** The organisation's endpoints for team access: its installation, installation tokens, teams and memberships. */
async function orgResponse(org: FakeOrg, req: Request, url: URL): Promise<Response | null> {
  if (url.hostname !== "api.github.com") return null;
  const auth = req.headers.get("Authorization") ?? "";
  if (/^\/orgs\/[^/]+\/installation$/.test(url.pathname)) {
    if (!auth.startsWith("Bearer eyJ")) return new Response("{}", { status: 401 });
    return org.installed ? Response.json({ id: 99 }) : new Response("{}", { status: 404 });
  }
  if (url.pathname === "/app/installations/99/access_tokens" && req.method === "POST") {
    const body = (await req.json()) as { permissions?: Record<string, string> };
    if (body.permissions?.members !== "read" || Object.keys(body.permissions).length !== 1) return new Response("{}", { status: 400 });
    if (!org.membersRead) return Response.json({ message: "The permissions requested are not granted to this installation." }, { status: 422 });
    org.tokens++;
    return Response.json({ token: ORG_TOKEN, expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString() }, { status: 201 });
  }
  const m = /^\/orgs\/[^/]+\/teams\/([^/]+)(\/members|\/memberships\/([^/]+))?$/.exec(url.pathname);
  if (!m) return null;
  if (auth !== `Bearer ${ORG_TOKEN}`) return new Response("{}", { status: 401 });
  if (org.failWith) return new Response("{}", { status: org.failWith });
  const team = org.teams.get(decodeURIComponent(m[1]!));
  if (!team) return new Response("{}", { status: 404 });
  if (!m[2]) return Response.json({ slug: m[1] });
  if (!org.membersRead) return new Response("{}", { status: 403 });
  if (m[3]) {
    const member = team.get(decodeURIComponent(m[3]));
    return member ? Response.json({ state: member.state, role: member.role }) : new Response("{}", { status: 404 });
  }
  const role = url.searchParams.get("role");
  return Response.json(
    [...team]
      .filter(([, u]) => u.state === "active" && (!role || role === "all" || u.role === role))
      .map(([login, u]) => ({ login, id: u.id, type: "User" })),
  );
}

let privateKey: Promise<string> | undefined;
/** A real RSA private key (PKCS#8 PEM) for the app's JWTs, made once. */
export function testPrivateKey(): Promise<string> {
  privateKey ??= (async () => {
    const pair = (await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const der = new Uint8Array((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer);
    return `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der)).replace(/.{64}/g, "$&\n")}\n-----END PRIVATE KEY-----\n`;
  })();
  return privateKey;
}

export function getSetCookies(res: Response): string[] {
  return res.headers.getSetCookie();
}

export function cookieValue(res: Response, name: string): string | undefined {
  for (const c of getSetCookies(res)) {
    const [pair] = c.split(";");
    const [k, v] = pair!.split("=");
    if (k === name) return v;
  }
  return undefined;
}

let tokenCounter = 0;

/** Runs the whole OAuth flow for `user` and returns the session cookie header value. */
export async function login(
  gh: FakeGitHub,
  user: { id: number; login: string },
  tokenOpts: { expires_in?: number; refresh_token?: string } = { expires_in: 28800, refresh_token: "ghr_testrefresh0000" },
  /** Give the user write access to the site repository first (who can log in). */
  opts: { writer?: boolean } = { writer: true },
): Promise<{ cookie: string; accessToken: string; callback: Response }> {
  const ip = freshIp();
  const start = await call("/auth/login", { ip });
  const authorize = new URL(start.headers.get("Location")!);
  const state = authorize.searchParams.get("state")!;
  const oauthCookie = cookieValue(start, "__Host-alasin_oauth")!;
  const accessToken = `ghu_testaccess${++tokenCounter}0000000`;
  gh.users.set(accessToken, { id: user.id, login: user.login, name: null });
  // Logging in needs write access to the site repository.
  if (opts.writer !== false && !gh.repo.collaborators.has(user.login)) gh.repo.collaborators.set(user.login, { permission: "write", id: user.id });
  gh.nextTokens.push({ access_token: accessToken, ...tokenOpts });
  const callback = await call(`/auth/callback?code=testcode&state=${encodeURIComponent(state)}`, {
    ip,
    cookie: `__Host-alasin_oauth=${oauthCookie}`,
  });
  const session = cookieValue(callback, "__Host-alasin_session");
  return { cookie: session ? `__Host-alasin_session=${session}` : "", accessToken, callback };
}
