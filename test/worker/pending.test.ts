// SPDX-License-Identifier: MIT
// Saving without publishing: edits of published posts and pages kept as
// pending changes in the drafts folder, and one Publish for everything saved.
import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { parseConfig } from "../../src/shared/config/schema";
import { ulid } from "../../src/shared/ulid";
import { ALLOWED_USER, testConfig } from "../fixtures";
import { call, type FakeGitHub, fakeGitHub, login, mutating } from "./helpers";

let gh: FakeGitHub;
let cookie: string;

beforeEach(async () => {
  gh = fakeGitHub();
  ({ cookie } = await login(gh, ALLOWED_USER));
  for (const bucket of [env.MEDIA, env.DRAFTS]) {
    const listed = await bucket.list();
    if (listed.objects.length) await bucket.delete(listed.objects.map((o) => o.key));
  }
});

const site = { ...testConfig.site, page_filename: "{parent}/{slug}.md", page_url: "/{parent}/{slug}/" };
const ENV = { ALASIN_CONFIG_JSON: JSON.stringify(parseConfig({ ...testConfig, site })) };

const post = (title: string, body = "Text.", slug = "trip") => `---\ntitle: "${title}"\ndate: 2026-10-15T09:30:00Z\nslug: "${slug}"\nauthor: "Writer"\n---\n\n${body}\n`;
const page = (slug: string, url: string) => `---\ntitle: "${slug}"\nslug: "${slug}"\nurl: "${url}"\nauthor: "Writer"\n---\n\nText.\n`;
const draft = (id: string, title: string, extra = "") => `---\ntitle: "${title}"\ndate: 2026-10-15T09:30:00Z\nslug: "${title.toLowerCase()}"\nauthor: "Writer"\n${extra}draftId: "${id}"\n---\n\nNew.\n`;
const shaOf = (path: string) => gh.repo.trees.get(gh.repo.lastCommit().tree)!.get(path)!;
const file = (path: string) => gh.repo.files().get(path);

const openFile = async (path: string) =>
  (await (await call(`/api/content/file?path=${encodeURIComponent(path)}`, { cookie }, ENV)).json()) as {
    content: string;
    sha: string;
    pending?: { id: string; content: string; sha: string; base: string };
  };
const savePending = (body: Record<string, unknown>) => call("/api/content/pending", { ...mutating(cookie, body), method: "PUT" }, ENV);
const publishAll = (items: Record<string, unknown>[]) => call("/api/publish", mutating(cookie, { items }), ENV);

/** A published post with a pending change saved. */
async function changedPost(body = "Changed.") {
  const path = "content/posts/trip.md";
  await gh.repo.write(path, post("Trip"));
  const opened = await openFile(path);
  const id = ulid();
  const res = await savePending({ path, id, content: post("Trip", body), sha: null, base: opened.sha });
  expect(res.status).toBe(200);
  const { sha } = (await res.json()) as { sha: string };
  return { path, id, sha, base: opened.sha };
}

describe("pending changes", () => {
  it("saves an edit of a published post as a pending change, leaving the site as it is", async () => {
    const { path, id, base } = await changedPost();
    expect(file(path)).toBe(post("Trip"));
    const saved = file(`drafts/posts/${id}.md`)!;
    expect(saved).toContain(`draftOf: "${path}"`);
    expect(saved).toContain(`draftBase: "${base}"`);
    expect(gh.repo.lastCommit().message).toBe("Save changes to post: Trip");

    // Opening the post opens its pending change, without the fields that make it one.
    const opened = await openFile(path);
    expect(opened.content).toBe(post("Trip"));
    expect(opened.pending).toMatchObject({ id, base, content: post("Trip", "Changed.") });

    // Saved again.
    const again = await savePending({ path, id, content: post("Trip", "Again."), sha: opened.pending!.sha, base });
    expect(again.status).toBe(200);
    expect(file(`drafts/posts/${id}.md`)).toContain("Again.");
  });

  it("keeps one pending change per file", async () => {
    const { path, base } = await changedPost();
    const res = await savePending({ path, id: ulid(), content: post("Trip", "Other device."), sha: null, base });
    expect(res.status).toBe(409);
  });

  it("starts a pending change only from the version on the site", async () => {
    const path = "content/posts/trip.md";
    await gh.repo.write(path, post("Trip"));
    const old = (await openFile(path)).sha;
    await gh.repo.write(path, post("Trip", "Edited on GitHub."));
    expect((await savePending({ path, id: ulid(), content: post("Trip", "Mine."), sha: null, base: old })).status).toBe(409);
  });

  it("discards a pending change and its photos", async () => {
    const { path, id, sha } = await changedPost();
    await env.DRAFTS.put(`${id}/photo.jpg`, "image");
    const res = await call("/api/content/pending/discard", mutating(cookie, { path, id, sha }), ENV);
    expect(res.status).toBe(200);
    expect(file(`drafts/posts/${id}.md`)).toBeUndefined();
    expect((await env.DRAFTS.list()).objects).toEqual([]);
    expect((await openFile(path)).pending).toBeUndefined();
  });

  it("never takes a draft's ID, so a draft's photos never go with a pending change (#543)", async () => {
    const path = "content/posts/trip.md";
    await gh.repo.write(path, post("Trip"));
    const base = (await openFile(path)).sha;
    const draftPage = ulid();
    const binned = ulid();
    await gh.repo.write(`drafts/pages/${draftPage}.md`, draft(draftPage, "About"));
    await gh.repo.write(`bin/drafts/posts/${binned}.md`, draft(binned, "Old"));
    for (const id of [draftPage, binned]) await env.DRAFTS.put(`${id}/photo.jpg`, "image");

    // Saved as a pending change: refused.
    for (const id of [draftPage, binned]) {
      expect((await savePending({ path, id, content: post("Trip", "Mine."), sha: null, base })).status).toBe(400);
      expect(file(`drafts/posts/${id}.md`)).toBeUndefined();
    }
    // Published as unsaved changes: held back. (A draft in the drafts folder is held as a conflict.)
    const res = await publishAll([{ kind: "change", path, id: binned, sha: null, base, content: post("Trip", "Mine.") }]);
    expect(await res.json()).toMatchObject({ held: [{ id: binned, error: "invalid" }] });
    expect((await publishAll([{ kind: "change", path, id: draftPage, sha: null, base, content: post("Trip", "Mine.") }])).status).toBe(200);
    expect(file(path)).toBe(post("Trip"));

    for (const id of [draftPage, binned]) expect(await env.DRAFTS.head(`${id}/photo.jpg`)).not.toBeNull();
  });

  it("refuses to unpublish, archive, delete or move a file with a pending change", async () => {
    const { path } = await changedPost();
    const sha = shaOf(path);
    for (const action of ["unpublish", "archive"]) {
      const res = await call("/api/lifecycle", mutating(cookie, { action, path, sha }), ENV);
      expect(await res.json()).toMatchObject({ error: "has_pending" });
    }
    expect(await (await call("/api/bin/delete", mutating(cookie, { path, sha }), ENV)).json()).toMatchObject({ error: "has_pending" });
  });

  it("refuses to move a page tree with a pending change under it", async () => {
    await gh.repo.write("content/pages/event.md", page("event", "/event/"));
    await gh.repo.write("content/pages/event/schedule.md", page("schedule", "/event/schedule/"));
    await gh.repo.write("content/pages/about.md", page("about", "/about/"));
    const sub = "content/pages/event/schedule.md";
    expect((await savePending({ path: sub, id: ulid(), content: page("schedule", "/event/schedule/").replace("Text.", "New."), sha: null, base: shaOf(sub) })).status).toBe(200);
    const res = await call("/api/content/move", mutating(cookie, { path: "content/pages/event.md", sha: shaOf("content/pages/event.md"), parent: "about" }), ENV);
    expect(await res.json()).toMatchObject({ error: "has_pending" });
  });
});

describe("publish everything saved", () => {
  it("publishes pending changes and drafts in one commit", async () => {
    const change = await changedPost();
    await gh.repo.write("content/pages/about.md", page("about", "/about/"));
    const aboutId = ulid();
    const aboutBase = shaOf("content/pages/about.md");
    await savePending({ path: "content/pages/about.md", id: aboutId, content: page("about", "/about/").replace("Text.", "See [news](/news/)."), sha: null, base: aboutBase });
    const news = ulid();
    await gh.repo.write(`drafts/pages/${news}.md`, draft(news, "News"));
    const commits = gh.repo.commits.size;

    const res = await publishAll([
      { kind: "change", path: change.path, id: change.id, sha: shaOf(`drafts/posts/${change.id}.md`) },
      { kind: "change", path: "content/pages/about.md", id: aboutId, sha: shaOf(`drafts/pages/${aboutId}.md`) },
      { kind: "draft", type: "page", id: news, sha: shaOf(`drafts/pages/${news}.md`) },
    ]);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { published: { path: string }[]; held: unknown[] };
    expect(body.held).toEqual([]);
    expect(body.published.map((p) => p.path)).toEqual(["content/posts/trip.md", "content/pages/about.md", "content/pages/news.md"]);
    expect(gh.repo.commits.size).toBe(commits + 1);
    expect(gh.repo.lastCommit().message).toMatch(/^Publish 3 changes\n\n- Trip\n- about\n- News\n\nAlasin-Published: /);

    expect(file("content/posts/trip.md")).toContain("Changed.");
    expect(file("content/posts/trip.md")).not.toContain("draftOf");
    expect(file("content/posts/trip.md")).toMatch(/lastmod: /);
    expect(file("content/pages/about.md")).toContain("See [news]");
    expect(file("content/pages/news.md")).toContain('url: "/news/"');
    for (const p of [`drafts/posts/${change.id}.md`, `drafts/pages/${aboutId}.md`, `drafts/pages/${news}.md`]) expect(file(p)).toBeUndefined();
  });

  it("moves a post whose address changed, as saving it would", async () => {
    const path = "content/posts/trip.md";
    await gh.repo.write(path, post("Trip").replace("author:", 'url: "/trip/"\nauthor:'));
    const id = ulid();
    const cfg = parseConfig({ ...testConfig, site: { ...site, post_url: "/{slug}/" } });
    const E = { ALASIN_CONFIG_JSON: JSON.stringify(cfg) };
    const text = post("Trip", "Text.", "summer-trip").replace("author:", 'url: "/trip/"\nauthor:');
    await call("/api/content/pending", { ...mutating(cookie, { path, id, content: text, sha: null, base: shaOf(path) }), method: "PUT" }, E);
    const res = await call("/api/publish", mutating(cookie, { items: [{ kind: "change", path, id, sha: shaOf(`drafts/posts/${id}.md`) }] }), E);
    expect(await res.json()).toMatchObject({ published: [{ path: "content/posts/summer-trip.md" }] });
    expect(file("content/posts/summer-trip.md")).toContain('url: "/summer-trip/"');
    expect(file(path)).toBeUndefined();
    expect(gh.repo.lastCommit().message).toBe("Update post: Trip");
  });

  it("holds back a change whose file was changed elsewhere, and publishes the rest", async () => {
    const change = await changedPost();
    await gh.repo.write(change.path, post("Trip", "Edited on GitHub."));
    const news = ulid();
    await gh.repo.write(`drafts/posts/${news}.md`, draft(news, "News"));
    const res = await publishAll([
      { kind: "change", path: change.path, id: change.id, sha: change.sha },
      { kind: "draft", type: "post", id: news, sha: shaOf(`drafts/posts/${news}.md`) },
    ]);
    const body = (await res.json()) as { published: { id: string }[]; held: { id: string; error: string }[] };
    expect(body.published.map((p) => p.id)).toEqual([news]);
    expect(body.held).toEqual([expect.objectContaining({ id: change.id, error: "changed_elsewhere" })]);
    expect(file(change.path)).toContain("Edited on GitHub.");
    expect(file(`drafts/posts/${change.id}.md`)).toBeDefined();
  });

  it("publishes the editor's unsaved changes in one commit, without saving them first", async () => {
    const path = "content/posts/trip.md";
    await gh.repo.write(path, post("Trip"));
    const base = shaOf(path);
    const commits = gh.repo.commits.size;
    const res = await publishAll([{ kind: "change", path, id: ulid(), sha: null, base, content: post("Trip", "Straight out.") }]);
    expect(await res.json()).toMatchObject({ held: [], published: [{ path }] });
    expect(gh.repo.commits.size).toBe(commits + 1);
    expect(file(path)).toContain("Straight out.");

    // Unsaved changes over a saved pending change replace it, in the same commit.
    const change = await changedPost();
    const again = await publishAll([{ kind: "change", path, id: change.id, sha: change.sha, content: post("Trip", "Newer.") }]);
    expect(await again.json()).toMatchObject({ held: [] });
    expect(file(path)).toContain("Newer.");
    expect(file(`drafts/posts/${change.id}.md`)).toBeUndefined();
  });

  it("holds back unsaved changes when a pending change was saved elsewhere meanwhile", async () => {
    const change = await changedPost();
    const res = await publishAll([{ kind: "change", path: change.path, id: ulid(), sha: null, base: change.base, content: post("Trip", "Mine.") }]);
    expect(await res.json()).toMatchObject({ held: [{ error: "conflict" }] });
  });

  it("holds back an item someone else is editing", async () => {
    const change = await changedPost();
    const locks = env.LOCKS.get(env.LOCKS.idFromName("locks"));
    await locks.acquire(`file:${change.path}`, "tab-other0", { uid: 9, login: "jane", name: "Jane Doe" }, 180_000);
    try {
      const body = (await (await publishAll([{ kind: "change", path: change.path, id: change.id, sha: change.sha }])).json()) as { held: { error: string }[]; commit?: string };
      expect(body.held).toEqual([expect.objectContaining({ error: "locked" })]);
      expect(body.commit).toBeUndefined();
    } finally {
      await locks.release(`file:${change.path}`, "tab-other0");
    }
  });

  it("publishes a draft page's tree with it, and doesn't publish a pending change as a draft", async () => {
    const [top, sub] = [ulid(), ulid()];
    await gh.repo.write(`drafts/pages/${top}.md`, draft(top, "Event"));
    await gh.repo.write(`drafts/pages/${sub}.md`, draft(sub, "Venue", `draftParent: "draft:${top}"\n`));
    const res = await publishAll([
      { kind: "draft", type: "page", id: top, sha: shaOf(`drafts/pages/${top}.md`) },
      { kind: "draft", type: "page", id: sub, sha: shaOf(`drafts/pages/${sub}.md`) },
    ]);
    const body = (await res.json()) as { published: { path: string }[]; held: unknown[] };
    expect(body.published.map((p) => p.path)).toEqual(["content/pages/event.md", "content/pages/event/venue.md"]);
    expect(body.held).toEqual([]);

    const change = await changedPost();
    const asDraft = await call(`/api/drafts/post/${change.id}/publish`, mutating(cookie, { sha: change.sha }), ENV);
    expect(asDraft.status).toBe(422);
    expect(file("content/posts/changed.md")).toBeUndefined();
  });

  it("stays within a Worker's requests for many items on a site with a menu", async () => {
    const MENU = { ALASIN_CONFIG_JSON: JSON.stringify(parseConfig({ ...testConfig, site: { ...site, page_menu: "main" } })) };
    const items: Record<string, unknown>[] = [];
    await gh.repo.write("content/pages/event.md", page("event", "/event/"));
    for (let n = 0; n < 15; n++) {
      const path = `content/pages/event/p${n}.md`;
      await gh.repo.write(path, page(`p${n}`, `/event/p${n}/`));
      const id = ulid();
      await call("/api/content/pending", { ...mutating(cookie, { path, id, content: page(`p${n}`, `/event/p${n}/`).replace("Text.", "New."), sha: null, base: shaOf(path) }), method: "PUT" }, MENU);
      items.push({ kind: "change", path, id, sha: shaOf(`drafts/pages/${id}.md`) });
    }
    const [top, sub] = [ulid(), ulid()];
    await gh.repo.write(`drafts/pages/${top}.md`, draft(top, "Venue"));
    await gh.repo.write(`drafts/pages/${sub}.md`, draft(sub, "Map", `draftParent: "draft:${top}"\n`));
    for (const id of [top, ulid()]) {
      if (id !== top) await gh.repo.write(`drafts/posts/${id}.md`, draft(id, `Post${items.length}`));
      items.push(id === top ? { kind: "draft", type: "page", id, sha: shaOf(`drafts/pages/${id}.md`) } : { kind: "draft", type: "post", id, sha: shaOf(`drafts/posts/${id}.md`) });
    }
    const before = gh.repo.tokens.length;
    const res = await call("/api/publish", mutating(cookie, { items }), MENU);
    const body = (await res.json()) as { published: unknown[]; held: { error: string }[] };
    // The first ones; any left over are held back for the next go.
    expect(body.published.length).toBeGreaterThanOrEqual(15);
    expect(body.held.every((h) => h.error === "later")).toBe(true);
    // A Worker on the Free plan may make 50 requests: well within them.
    expect(gh.repo.tokens.length - before).toBeLessThanOrEqual(45);
  });

  it("limits how many items go at once", async () => {
    const items = Array.from({ length: 21 }, () => ({ kind: "draft", type: "post", id: ulid(), sha: "a".repeat(40) }));
    expect((await publishAll(items)).status).toBe(400);
  });
});
