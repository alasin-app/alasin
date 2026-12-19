// SPDX-License-Identifier: MIT
// Page trees as drafts: a draft page under another draft page
// (`draftParent: draft:<draftId>`), published with the pages under it in one
// commit, or alone (its subpage drafts then go under its folder).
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
const MENU = { ALASIN_CONFIG_JSON: JSON.stringify(parseConfig({ ...testConfig, site: { ...site, page_menu: "main" } })) };
const BUNDLES = { ALASIN_CONFIG_JSON: JSON.stringify(parseConfig({ ...testConfig, site: { ...site, page_filename: "{parent}/{slug}/index.md" } })) };

const draftPage = (id: string, slug: string, parent = "", body = "Text.") =>
  `---\ntitle: "${slug[0]!.toUpperCase()}${slug.slice(1)}"\ndate: 2026-10-15T09:30:00Z\nslug: "${slug}"\nauthor: "Writer"\n${parent ? `draftParent: "${parent}"\n` : ""}draftId: "${id}"\n---\n\n${body}\n`;
const shaOf = (path: string) => gh.repo.trees.get(gh.repo.lastCommit().tree)!.get(path)!;
const file = (path: string) => gh.repo.files().get(path);
const publish = (id: string, body: Record<string, unknown> = {}, cfg = ENV) =>
  call(`/api/drafts/page/${id}/publish`, mutating(cookie, { sha: shaOf(`drafts/pages/${id}.md`), ...body }), cfg);

/** event (draft) › schedule (draft) › day1 (draft), and venue (draft) under event; plus an unrelated draft. */
async function eventTree() {
  const ids = { event: ulid(), schedule: ulid(), day1: ulid(), venue: ulid(), other: ulid() };
  await gh.repo.write(`drafts/pages/${ids.event}.md`, draftPage(ids.event, "event"));
  await gh.repo.write(`drafts/pages/${ids.schedule}.md`, draftPage(ids.schedule, "schedule", `draft:${ids.event}`));
  await gh.repo.write(`drafts/pages/${ids.day1}.md`, draftPage(ids.day1, "day1", `draft:${ids.schedule}`, "![Map](/api/draft-media/" + ids.day1 + "/map.jpg)"));
  await gh.repo.write(`drafts/pages/${ids.venue}.md`, draftPage(ids.venue, "venue", `draft:${ids.event}`));
  await gh.repo.write(`drafts/pages/${ids.other}.md`, draftPage(ids.other, "other"));
  await env.DRAFTS.put(`${ids.day1}/map.jpg`, "image", { httpMetadata: { contentType: "image/jpeg" } });
  return ids;
}

describe("page trees as drafts", () => {
  it("publishes a draft page with every draft under it in one commit", async () => {
    const ids = await eventTree();
    const commits = gh.repo.commits.size;
    const before = gh.repo.tokens.length;
    const res = await publish(ids.event, { tree: true });
    expect(res.status).toBe(200);
    // As many GitHub requests for a tree as for one page.
    expect(gh.repo.tokens.length - before).toBeLessThanOrEqual(12);
    expect(gh.repo.commits.size).toBe(commits + 1);
    const body = (await res.json()) as { path: string; published: { id: string; path: string }[] };
    expect(body.path).toBe("content/pages/event.md");
    expect(body.published.map((p) => p.path)).toEqual([
      "content/pages/event.md",
      "content/pages/event/schedule.md",
      "content/pages/event/venue.md",
      "content/pages/event/schedule/day1.md",
    ]);
    expect(file("content/pages/event/schedule/day1.md")).toContain('url: "/event/schedule/day1/"');
    expect(file("content/pages/event/schedule/day1.md")).not.toContain("draftParent");
    expect(file("content/pages/event/schedule/day1.md")).not.toContain("/api/draft-media/");
    for (const id of [ids.event, ids.schedule, ids.day1, ids.venue]) expect(file(`drafts/pages/${id}.md`)).toBeUndefined();
    expect(file(`drafts/pages/${ids.other}.md`)).toBeDefined();
    expect(gh.repo.lastCommit().message).toMatch(/^Publish page tree: Event \(\+3 pages\)\n\n/);
    // The drafts' images moved to MEDIA.
    expect((await env.DRAFTS.list()).objects).toEqual([]);

    // Each draft can tell where it went, from another device.
    const fate = await (await call(`/api/drafts/page/${ids.day1}/fate`, { cookie }, ENV)).json();
    expect(fate).toEqual({ state: "published", path: "content/pages/event/schedule/day1.md", exists: true });
  });

  it("gives each page of the tree its menu entry under the one above it", async () => {
    const ids = await eventTree();
    expect((await publish(ids.event, { tree: true }, MENU)).status).toBe(200);
    expect(file("content/pages/event/schedule/day1.md")).toContain('parent: "p_event__schedule"');
  });

  it("publishes a parent alone, its subpage drafts staying drafts under its folder", async () => {
    const ids = await eventTree();
    const res = await publish(ids.event);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ path: "content/pages/event.md", moved: [ids.schedule, ids.venue] });
    expect(file(`drafts/pages/${ids.schedule}.md`)).toContain('draftParent: "event"');
    expect(file(`drafts/pages/${ids.venue}.md`)).toContain('draftParent: "event"');
    // Nested ones still go under their draft.
    expect(file(`drafts/pages/${ids.day1}.md`)).toContain(`draftParent: "draft:${ids.schedule}"`);
    expect(gh.repo.lastCommit().message).toBe("Publish page: Event");

    // Then the subpage, with its own subpage.
    expect((await publish(ids.schedule, { tree: true })).status).toBe(200);
    expect(file("content/pages/event/schedule/day1.md")).toBeDefined();
  });

  it("doesn't publish a page alone while the page it goes under is a draft", async () => {
    const ids = await eventTree();
    const res = await publish(ids.schedule, { tree: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "parent_is_draft" });
    expect(file(`drafts/pages/${ids.schedule}.md`)).toBeDefined();
  });

  it("says when the draft it goes under no longer exists", async () => {
    const id = ulid();
    await gh.repo.write(`drafts/pages/${id}.md`, draftPage(id, "lost", `draft:${ulid()}`));
    const res = await publish(id);
    expect(await res.json()).toMatchObject({ error: "no_parent" });
  });

  it("refuses while someone else has a draft of the tree open", async () => {
    const ids = await eventTree();
    const locks = env.LOCKS.get(env.LOCKS.idFromName("locks"));
    await locks.acquire(`draft:${ids.day1}`, "tab-other0", { uid: 9, login: "jane", name: "Jane Doe" }, 180_000);
    try {
      const res = await publish(ids.event, { tree: true });
      expect(await res.json()).toMatchObject({ error: "locked" });
      expect(file("content/pages/event.md")).toBeUndefined();
    } finally {
      await locks.release(`draft:${ids.day1}`, "tab-other0");
    }
  });

  it("refuses two pages of the tree at one address, and a page at its parent's address", async () => {
    const ids = await eventTree();
    await gh.repo.write(`drafts/pages/${ids.venue}.md`, draftPage(ids.venue, "schedule", `draft:${ids.event}`));
    const res = await publish(ids.event, { tree: true });
    expect(res.status).toBe(409);
    expect(file("content/pages/event.md")).toBeUndefined();

    await gh.repo.write(`drafts/pages/${ids.venue}.md`, draftPage(ids.venue, "event", `draft:${ids.event}`));
    expect((await publish(ids.event, { tree: true })).status).toBe(409);
  });

  it("refuses pages under a page bundle", async () => {
    const ids = await eventTree();
    const res = await publish(ids.event, { tree: true }, BUNDLES);
    expect(await res.json()).toMatchObject({ error: "no_subpages" });
    expect((await publish(ids.event, {}, BUNDLES)).status).toBe(422);
  });

  it("leaves out drafts whose draftParent loops", async () => {
    const [a, b] = [ulid(), ulid()];
    const top = ulid();
    await gh.repo.write(`drafts/pages/${top}.md`, draftPage(top, "top"));
    await gh.repo.write(`drafts/pages/${a}.md`, draftPage(a, "a", `draft:${b}`));
    await gh.repo.write(`drafts/pages/${b}.md`, draftPage(b, "b", `draft:${a}`));
    const res = await publish(top, { tree: true });
    expect(await res.json()).toMatchObject({ published: [{ id: top }] });
    expect((await publish(a, { tree: true })).status).toBe(409);
  });

  it("refuses a page of the tree without an author", async () => {
    const ids = await eventTree();
    await gh.repo.write(`drafts/pages/${ids.venue}.md`, draftPage(ids.venue, "venue", `draft:${ids.event}`).replace('author: "Writer"\n', ""));
    const res = await publish(ids.event, { tree: true });
    expect(await res.json()).toMatchObject({ error: "no_author" });
    expect(file("content/pages/event.md")).toBeUndefined();
  });

  it("doesn't delete a draft page that drafts go under", async () => {
    const ids = await eventTree();
    const path = `drafts/pages/${ids.event}.md`;
    const res = await call("/api/bin/delete", mutating(cookie, { path, sha: shaOf(path) }), ENV);
    expect(res.status).toBe(409);
    expect(((await res.json()) as { message: string }).message).toContain('"Schedule"');
    const leaf = `drafts/pages/${ids.venue}.md`;
    expect((await call("/api/bin/delete", mutating(cookie, { path: leaf, sha: shaOf(leaf) }), ENV)).status).toBe(200);
  });
});
