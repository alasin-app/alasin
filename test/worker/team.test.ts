// SPDX-License-Identifier: MIT
// Access through an organisation team (#505): with `github.team`, the team's
// active members may log in and nobody else; checked with the app's
// installation token, failing closed when the team or the permission is missing.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildDeployment, serializeDeployment } from "../../src/shared/config/deployment";
import { parseConfig } from "../../src/shared/config/schema";
import { forgetTeamTokens } from "../../src/worker/lib/team";
import { ALLOWED_USER, STRANGER, testConfig } from "../fixtures";
import { call, type FakeGitHub, fakeGitHub, freshIp, login, testPrivateKey, useEnv } from "./helpers";
import { FakeRepo } from "./fake-repo";

let gh: FakeGitHub;
let editors: Map<string, { id: number; role: "member" | "maintainer"; state: "active" | "pending" }>;

const withTeam = { ...testConfig, github: { ...testConfig.github, team: "editors" } };

beforeEach(async () => {
  gh = fakeGitHub();
  forgetTeamTokens();
  editors = new Map();
  gh.org.teams.set("editors", editors);
  useEnv({ ALASIN_CONFIG_JSON: JSON.stringify(parseConfig(withTeam)), GITHUB_APP_PRIVATE_KEY: await testPrivateKey() });
  await env.KV.delete(`team:${gh.repo.owner}/editors`);
});
afterEach(() => {
  useEnv({});
  vi.restoreAllMocks();
});

/** Runs the OAuth flow for `user` without granting anything. */
async function signIn(user: { id: number; login: string }) {
  const ip = freshIp();
  const start = await call("/auth/login", { ip });
  const state = new URL(start.headers.get("Location")!).searchParams.get("state")!;
  const oauth = start.headers.getSetCookie().find((c) => c.startsWith("__Host-alasin_oauth="))!.split(";")[0]!;
  const token = `ghu_access_${user.login}_000000`;
  gh.users.set(token, { id: user.id, login: user.login, name: null });
  gh.nextTokens.push({ access_token: token, expires_in: 28800, refresh_token: "ghr_testrefresh0000" });
  const res = await call(`/auth/callback?code=c&state=${encodeURIComponent(state)}`, { ip, cookie: oauth });
  const session = res.headers.getSetCookie().find((c) => c.startsWith("__Host-alasin_session="))?.split(";")[0];
  return { location: res.headers.get("Location"), cookie: session ?? "" };
}

const member = (user: { id: number; login: string }, role: "member" | "maintainer" = "member") => editors.set(user.login, { id: user.id, role, state: "active" });

describe("access through a team", () => {
  it("lets in the team's active members, and not others with write access", async () => {
    member(STRANGER);
    expect((await signIn(STRANGER)).location).toBe("/");
    // Write access (even admin) isn't enough when the site has a team.
    gh.repo.collaborators.set("owner", { permission: "admin", id: 801 });
    expect((await signIn({ login: "owner", id: 801 })).location).toBe("/?login_error=not_allowed");
    // An invitation not yet accepted isn't membership.
    editors.set("invited", { id: 802, role: "member", state: "pending" });
    expect((await signIn({ login: "invited", id: 802 })).location).toBe("/?login_error=not_allowed");
    expect(gh.revoked).toContain("ghu_access_owner_000000");
    // The installation token is kept between checks.
    expect(gh.org.tokens).toBe(1);
  });

  it("refuses everyone, with an admin's message, when the app lacks Members: read", async () => {
    member(STRANGER);
    gh.org.membersRead = false;
    expect((await signIn(STRANGER)).location).toBe("/?login_error=team_setup");
  });

  it("refuses everyone, with an admin's message, when the team doesn't exist or the app isn't installed", async () => {
    gh.org.teams.clear();
    expect((await signIn(STRANGER)).location).toBe("/?login_error=team_setup");
    gh.org.installed = false;
    forgetTeamTokens();
    expect((await signIn(STRANGER)).location).toBe("/?login_error=team_setup");
  });

  it("says GitHub didn't answer when it can't tell", async () => {
    member(STRANGER);
    gh.org.failWith = 502;
    expect((await signIn(STRANGER)).location).toBe("/?login_error=github");
  });

  it("logs out someone removed from the team at the next hourly check", async () => {
    member(ALLOWED_USER);
    const { cookie } = await login(gh, ALLOWED_USER, undefined, { writer: false });
    expect((await call("/api/me", { cookie })).status).toBe(200);
    editors.delete(ALLOWED_USER.login);
    expect((await call("/api/me", { cookie })).status).toBe(200);
    const later = Date.now() + 61 * 60 * 1000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    const res = await call("/api/me", { cookie });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "not_allowed" });
  });

  it("refuses a site's requests while the team can't be checked, and keeps the session for when it's fixed", async () => {
    member(ALLOWED_USER);
    const { cookie } = await login(gh, ALLOWED_USER, undefined, { writer: false });
    gh.org.teams.clear();
    const later = Date.now() + 61 * 60 * 1000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    const refused = await call("/api/locks", { cookie });
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: "team_setup" });
    gh.org.teams.set("editors", editors);
    expect((await call("/api/locks", { cookie })).status).toBe(200);
  });

  it("lists the team's members with their roles and the team's page", async () => {
    member(ALLOWED_USER, "maintainer");
    member({ login: "jane", id: 424242 });
    editors.set("invited", { id: 802, role: "member", state: "pending" });
    gh.repo.collaborators.set("developer", { permission: "write", id: 803 });
    gh.profiles.set(424242, "Jane Doe");
    const { cookie } = await login(gh, ALLOWED_USER, undefined, { writer: false });
    const res = await call("/api/users", { cookie });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      repository: `${gh.repo.owner}/${gh.repo.name}`,
      branch: gh.repo.branch,
      team: { name: `${gh.repo.owner}/editors`, url: `https://github.com/orgs/${gh.repo.owner}/teams/editors/members` },
      users: [
        { login: ALLOWED_USER.login, id: ALLOWED_USER.id, name: null, role: "maintainer", you: true },
        { login: "jane", id: 424242, name: "Jane Doe", role: "member", you: false },
      ],
    });
  });
});

describe("a team for some sites of a deployment", () => {
  it("gives each site by its own rule", async () => {
    const deployment = buildDeployment(testConfig as Record<string, unknown>, {
      one: {},
      two: { site: { url: "https://two.example.com" }, github: { repo: "second-site", team: "editors" }, media: { public_url: "https://media.two.example.com/" } },
    });
    gh.others.push(new FakeRepo("example-owner", "second-site", "main"));
    useEnv({ ALASIN_CONFIG_JSON: serializeDeployment(deployment), GITHUB_APP_PRIVATE_KEY: await testPrivateKey() });
    // A writer of both repositories who isn't in the team gets only the first site.
    gh.repo.collaborators.set(STRANGER.login, { permission: "write", id: STRANGER.id });
    gh.others[0]!.collaborators.set(STRANGER.login, { permission: "write", id: STRANGER.id });
    const { cookie } = await signIn(STRANGER);
    const sites = async () => ((await (await call("/api/me", { cookie })).json()) as { sites: { id: string }[] }).sites.map((s) => s.id);
    expect(await sites()).toEqual(["one"]);
    expect((await call("/api/sites/two/locks", { cookie })).status).toBe(403);
    member(STRANGER);
    expect(await sites()).toEqual(["one", "two"]);
  });
});
