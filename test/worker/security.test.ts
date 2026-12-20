// SPDX-License-Identifier: MIT
// Security rules that had no test of their own (#489). Each is a row of the
// Security Model (wiki/Security-Model.md).
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "../../src/shared/config/schema";
import { ulid } from "../../src/shared/ulid";
import { cleanupDrafts } from "../../src/worker/cleanup";
import { Repo } from "../../src/worker/lib/repo";
import { ALLOWED_USER, APP_URL, OTHER_ALLOWED_USER, STRANGER, testConfig } from "../fixtures";
import { jpeg } from "../images";
import { call, type FakeGitHub, fakeGitHub, freshIp, login, mutating } from "./helpers";

let gh: FakeGitHub;

beforeEach(async () => {
  gh = fakeGitHub();
  for (const bucket of [env.MEDIA, env.DRAFTS]) {
    const listed = await bucket.list();
    if (listed.objects.length) await bucket.delete(listed.objects.map((o) => o.key));
  }
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** A rate limiter that refuses the keys starting with `refused`, and lets everything else through. */
const refusing = (refused: string) => ({ limit: async ({ key }: { key: string }) => ({ success: !key.startsWith(refused) }) }) as unknown as RateLimit;

describe("edit locks between two users", () => {
  it("gives the second user read-only, and only the holder renews or releases", async () => {
    const a = (await login(gh, ALLOWED_USER)).cookie;
    const b = (await login(gh, OTHER_ALLOWED_USER)).cookie;
    const key = `draft:${ulid()}`;
    const lock = (cookie: string, action: string, lockId: string) => call(`/api/locks/${action}`, mutating(cookie, { key, lockId }));

    expect((await lock(a, "acquire", "tab-aaaaaaaa")).status).toBe(200);
    // The second user is told who is editing: the app opens it read-only.
    const refused = await lock(b, "acquire", "tab-bbbbbbbb");
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ held: false, holder: { uid: ALLOWED_USER.id } });
    // Not the holder: renewing is refused, releasing does nothing.
    expect((await lock(b, "renew", "tab-bbbbbbbb")).status).toBe(409);
    await lock(b, "release", "tab-bbbbbbbb");
    const status = await call(`/api/locks/status?key=${encodeURIComponent(key)}&lockId=tab-aaaaaaaa`, { cookie: a });
    expect(await status.json()).toEqual({ state: "mine" });
    // Nobody learns the holder's lock ID, which is what renewing and releasing need.
    const listed = await (await call("/api/locks", { cookie: b })).text();
    expect(listed).not.toContain("tab-aaaaaaaa");
  });

  it("answers lock routes without a session with 401", async () => {
    const headers = { "X-Alasin": "1", Origin: APP_URL, "Content-Type": "application/json" };
    expect((await call("/api/locks")).status).toBe(401);
    for (const action of ["acquire", "renew", "release"]) {
      const res = await call(`/api/locks/${action}`, { method: "POST", headers, body: JSON.stringify({ key: `draft:${ulid()}`, lockId: "tab-aaaaaaaa" }) });
      expect(res.status).toBe(401);
    }
  });
});

describe("rate limits", () => {
  it("refuses the OAuth callback when its limit is reached", async () => {
    const res = await call(`/auth/callback?code=x&state=y`, { ip: freshIp() }, { RL_AUTH: refusing("callback:") });
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/?login_error=rate_limited");
  });

  it("refuses uploads when their limit is reached", async () => {
    const { cookie } = await login(gh, ALLOWED_USER);
    const res = await call(
      `/api/draft-media/${ulid()}/photo.jpg`,
      { method: "PUT", cookie, headers: { "X-Alasin": "1", Origin: APP_URL, "Content-Type": "image/jpeg" }, body: jpeg() },
      { RL_UPLOAD: refusing("upload:") },
    );
    expect(res.status).toBe(429);
  });

  it("refuses commits when their limit is reached", async () => {
    const { cookie } = await login(gh, ALLOWED_USER);
    const id = ulid();
    const content = `---\ntitle: "Trip"\ndraftId: "${id}"\n---\n\nText.\n`;
    const res = await call(`/api/drafts/post/${id}`, { ...mutating(cookie, { content, sha: null }), method: "PUT" }, { RL_COMMIT: refusing("commit:") });
    expect(res.status).toBe(429);
    expect(gh.repo.files().get(`drafts/posts/${id}.md`)).toBeUndefined();
  });
});

describe("sign-in log", () => {
  it("records sign-ins and refused sign-ins with the GitHub user ID, and logouts", async () => {
    const logged = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const events = () => logged.mock.calls.map(([line]) => JSON.parse(String(line)) as { event: string; uid?: number });
    await login(gh, STRANGER, undefined, { writer: false });
    const { cookie } = await login(gh, ALLOWED_USER);
    await call("/auth/logout", mutating(cookie));
    expect(events()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ event: "login_rejected_not_allowed", uid: STRANGER.id }),
        expect.objectContaining({ event: "login", uid: ALLOWED_USER.id }),
        expect.objectContaining({ event: "logout", uid: ALLOWED_USER.id }),
      ]),
    );
  });
});

describe("logout", () => {
  it("tells the browser to clear its caches and storage", async () => {
    const { cookie } = await login(gh, ALLOWED_USER);
    const res = await call("/auth/logout", mutating(cookie));
    expect(res.status).toBe(204);
    expect(res.headers.get("Clear-Site-Data")).toBe('"cache", "storage"');
  });
});

describe("draft deletion never reaches MEDIA", () => {
  it("leaves an object in MEDIA at a draft image's key, when the draft is deleted for good and in the nightly cleanup", async () => {
    const { cookie } = await login(gh, ALLOWED_USER);
    const [binned, gone] = [ulid(), ulid()];
    for (const id of [binned, gone]) {
      await env.DRAFTS.put(`${id}/photo.jpg`, "draft image");
      await env.MEDIA.put(`${id}/photo.jpg`, "published image");
    }
    // Deleted for good from the Bin: its photos leave DRAFTS.
    const path = `bin/drafts/posts/${binned}.md`;
    await gh.repo.write(path, `---\ntitle: "Old"\ndraftId: "${binned}"\n---\n`);
    const sha = gh.repo.trees.get(gh.repo.lastCommit().tree)!.get(path)!;
    expect((await call("/api/bin/purge", mutating(cookie, { items: [{ path, sha }] }))).status).toBe(200);
    expect(await env.DRAFTS.head(`${binned}/photo.jpg`)).toBeNull();

    // A folder whose draft no longer exists: the nightly cleanup removes it from DRAFTS.
    const repo = new Repo("installation-token", gh.repo.owner, gh.repo.name, gh.repo.branch);
    const result = await cleanupDrafts(env.DRAFTS, repo, parseConfig(testConfig), Date.now() + 365 * 24 * 60 * 60 * 1000);
    expect(result.removedFolders).toContain(gone);

    for (const id of [binned, gone]) expect(await (await env.MEDIA.get(`${id}/photo.jpg`))!.text()).toBe("published image");
  });
});

describe("unexpected errors", () => {
  it("answer with a generic message, keeping the details in the log", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { cookie } = await login(gh, ALLOWED_USER);
    const failing = { list: async () => Promise.reject(new Error("bucket detail at /internal/path")) } as unknown as R2Bucket;
    const res = await call("/api/media-bin", { cookie }, { DRAFTS: failing });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "internal", message: "Something went wrong. Please try again." });
    expect(text).not.toContain("internal/path");
  });
});

describe("GitHub tokens", () => {
  it("never appear in a response to the browser", async () => {
    const refreshToken = "ghr_testrefresh0000";
    const { cookie, accessToken, callback } = await login(gh, ALLOWED_USER, { expires_in: 28800, refresh_token: refreshToken });
    const responses = [callback];
    for (const path of ["/api/me", "/api/site", "/api/content", "/api/drafts", "/api/users", "/api/locks"]) responses.push(await call(path, { cookie }));
    for (const res of responses) {
      const text = [...res.headers].map(([k, v]) => `${k}: ${v}`).join("\n") + "\n" + (await res.text());
      expect(text).not.toContain(accessToken);
      expect(text).not.toContain(refreshToken);
    }
  });
});
