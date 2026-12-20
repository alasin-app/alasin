// SPDX-License-Identifier: MIT
// GitHub helpers for setup: username → ID lookup, the App Manifest flow
// (creates the GitHub App with the right permissions in one click), finding
// the app's installation on the site repository, and checking a site's team.

import { createPrivateKey, createSign, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";

const API = "https://api.github.com";
const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Alasin-setup" };

export async function lookupUser(login: string): Promise<{ id: number; login: string; type: string } | null> {
  const res = await fetch(`${API}/users/${encodeURIComponent(login)}`, { headers });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub returned ${res.status} for user ${login}`);
  return (await res.json()) as { id: number; login: string; type: string };
}

/** "public", "private-or-missing" (404 without auth), or "error". */
export async function repoVisibility(owner: string, repo: string): Promise<{ status: "public" | "private-or-missing"; defaultBranch?: string }> {
  const res = await fetch(`${API}/repos/${owner}/${repo}`, { headers });
  if (res.status === 404) return { status: "private-or-missing" };
  if (!res.ok) throw new Error(`GitHub returned ${res.status} for ${owner}/${repo}`);
  const data = (await res.json()) as { private: boolean; default_branch: string };
  return { status: data.private ? "private-or-missing" : "public", defaultBranch: data.default_branch };
}

export function openBrowser(url: string) {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true }).unref();
  } catch {
    // The URL is printed as well.
  }
}

export interface CreatedApp {
  id: number;
  slug: string;
  clientId: string;
  clientSecret: string;
  /** PKCS#8 PEM, the format Web Crypto in the Worker imports. */
  privateKeyPkcs8: string;
  htmlUrl: string;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * GitHub App Manifest flow: serves a local page that posts the manifest to
 * GitHub, waits for GitHub to redirect back with a one-time code, and
 * exchanges it for the app's credentials.
 */
export async function createAppWithManifest(opts: {
  name: string;
  appUrl: string;
  callbackUrls: string[];
  organization?: string;
  /** Ask for the organisation permission Members: read, for sites with a team (#505). */
  members?: boolean;
  log: (msg: string) => void;
}): Promise<CreatedApp> {
  const state = randomBytes(24).toString("hex");
  return new Promise((resolve, reject) => {
    const server = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const port = (server.address() as { port: number }).port;
      if (url.pathname === "/") {
        const manifest = {
          name: opts.name,
          url: opts.appUrl,
          description: "Login and commits for the Alasin editor.",
          // Public: GitHub hides a private app from everyone but its owner, so
          // other users couldn't even sign in. Who may log in is decided by
          // write access to the site repository, and the app only reaches the repository it's installed on.
          public: true,
          redirect_url: `http://127.0.0.1:${port}/callback`,
          callback_urls: opts.callbackUrls,
          request_oauth_on_install: false,
          setup_on_update: false,
          hook_attributes: { url: opts.appUrl, active: false },
          default_permissions: { contents: "write", metadata: "read", ...(opts.members ? { members: "read" } : {}) },
          default_events: [],
        };
        const action = opts.organization
          ? `https://github.com/organizations/${encodeURIComponent(opts.organization)}/settings/apps/new?state=${state}`
          : `https://github.com/settings/apps/new?state=${state}`;
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<!doctype html><meta charset="utf-8"><title>Create GitHub App</title>
<body style="font:17px -apple-system,system-ui,sans-serif;max-width:32em;margin:4em auto;padding:0 1em">
<h1>Create the GitHub App</h1>
<p>Continue to GitHub to create <b>${escapeHtml(opts.name)}</b> with read &amp; write access to repository contents.</p>
<form method="post" action="${escapeHtml(action)}"><input type="hidden" name="manifest" value="${escapeHtml(JSON.stringify(manifest))}">
<button type="submit" style="font:inherit;padding:.6em 1.2em">Continue to GitHub</button></form></body>`);
        return;
      }
      if (url.pathname === "/callback") {
        const code = url.searchParams.get("code");
        if (url.searchParams.get("state") !== state || !code) {
          res.writeHead(400, { "Content-Type": "text/plain" }).end("State mismatch. Run setup again.");
          return;
        }
        try {
          const conv = await fetch(`${API}/app-manifests/${encodeURIComponent(code)}/conversions`, { method: "POST", headers });
          if (!conv.ok) throw new Error(`GitHub returned ${conv.status} for the manifest conversion`);
          const data = (await conv.json()) as { id: number; slug: string; client_id: string; client_secret: string; pem: string; html_url: string };
          const pkcs8 = createPrivateKey(data.pem).export({ type: "pkcs8", format: "pem" }).toString();
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(`<!doctype html><meta charset="utf-8"><body style="font:17px -apple-system,system-ui,sans-serif;max-width:32em;margin:4em auto">
<h1>GitHub App created</h1><p>You can close this tab and return to the terminal.</p></body>`);
          server.close();
          // The browser keeps its connection open; without this the process doesn't exit.
          server.closeIdleConnections();
          resolve({ id: data.id, slug: data.slug, clientId: data.client_id, clientSecret: data.client_secret, privateKeyPkcs8: pkcs8, htmlUrl: data.html_url });
        } catch (err) {
          res.writeHead(500, { "Content-Type": "text/plain" }).end("Creating the app failed; see the terminal.");
          server.close();
          server.closeIdleConnections();
          reject(err);
        }
        return;
      }
      res.writeHead(404).end();
    });
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as { port: number }).port;
      const url = `http://127.0.0.1:${port}/`;
      opts.log(`Opening ${url} — if no browser opens, open it yourself.`);
      openBrowser(url);
    });
  });
}

/** Converts a GitHub App private key (PKCS#1 or PKCS#8 PEM) to PKCS#8 PEM. */
export function toPkcs8(pem: string): string {
  return createPrivateKey(pem).export({ type: "pkcs8", format: "pem" }).toString();
}

function appJwt(appId: number, privateKey: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iat: now - 60, exp: now + 540, iss: String(appId) })}`;
  const sig = createSign("RSA-SHA256").update(body).sign(privateKey).toString("base64url");
  return `${body}.${sig}`;
}

/** The app's installation ID on the repository, or null if it isn't installed there. */
export async function findInstallation(appId: number, privateKey: string, owner: string, repo: string): Promise<number | null> {
  const res = await fetch(`${API}/repos/${owner}/${repo}/installation`, {
    headers: { ...headers, Authorization: `Bearer ${appJwt(appId, privateKey)}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub returned ${res.status} looking up the installation`);
  return ((await res.json()) as { id: number }).id;
}

/** `gh api` with the operator's own login; null if gh isn't there or GitHub refuses (the status in `error`). */
function ghApi(path: string, jq: string, accept?: string): { out: string } | { error: string } {
  const args = ["api", path, "--jq", jq, ...(accept ? ["-H", `Accept: ${accept}`] : [])];
  const r = spawnSync("gh", args, { encoding: "utf8" });
  if (r.error) return { error: "gh-missing" };
  if (r.status !== 0) return { error: /HTTP (\d{3})/.exec(r.stderr)?.[1] ?? (r.stderr.trim() || "failed") };
  return { out: r.stdout.trim() };
}

/**
 * What's wrong with a site's team (#505), as steps to fix it; empty when the
 * team exists, has Write on the repository and the app's installation has
 * Members: read. Asked with the GitHub CLI's login (an organisation owner can
 * see all three). `unchecked`: what couldn't be checked, and why.
 */
export function teamProblems(owner: string, repo: string, team: string, appId: number): { problems: string[]; unchecked: string[] } {
  const problems: string[] = [];
  const unchecked: string[] = [];
  const found = ghApi(`orgs/${owner}/teams/${team}`, ".slug");
  if ("error" in found) {
    if (found.error === "gh-missing") return { problems, unchecked: ["the GitHub CLI (gh) isn't installed: check the team, its Write access and the app's Members: read permission by hand"] };
    if (found.error === "404") problems.push(`The organisation ${owner} has no team "${team}" (or you can't see it): create it, or set github.team to the slug in the team's URL.`);
    else unchecked.push(`the team (GitHub answered ${found.error}; is \`gh auth status\` logged in as an owner of ${owner}?)`);
  } else {
    const access = ghApi(`orgs/${owner}/teams/${team}/repos/${owner}/${repo}`, ".permissions.push", "application/vnd.github.v3.repository+json");
    if ("error" in access && access.error === "404") problems.push(`The team ${owner}/${team} has no access to ${owner}/${repo}: in the repository's Settings → Collaborators and teams, add the team with the Write role.`);
    else if ("error" in access) unchecked.push(`the team's access to ${owner}/${repo} (GitHub answered ${access.error})`);
    else if (access.out !== "true") problems.push(`The team ${owner}/${team} can't push to ${owner}/${repo}: give it the Write role (or higher) in the repository's Settings → Collaborators and teams.`);
  }
  const installed = ghApi(`orgs/${owner}/installations`, `.installations[] | select(.app_id == ${appId}) | .permissions.members // "none"`);
  const howTo = `In the app's settings (Permissions & events → Organization permissions → Members), choose Read-only and save; then approve the new permission on the installation (${owner}'s Settings → GitHub Apps → the app → Review request).`;
  if ("error" in installed) {
    unchecked.push(
      `the app's permissions on ${owner} (GitHub answered ${installed.error}; only the organisation's owners can see them). Make sure its installation on ${owner} has the organisation permission Members: read. ${howTo}`,
    );
  } else if (!installed.out) problems.push(`The GitHub App isn't installed on the organisation ${owner}.`);
  else if (installed.out === "none") problems.push(`The GitHub App's installation on ${owner} lacks the organisation permission Members: read. ${howTo}`);
  return { problems, unchecked };
}
