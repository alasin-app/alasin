// SPDX-License-Identifier: MIT
// Pages under a parent page (`{parent}` in page_filename): renaming and moving
// a page with what is under it, and what is refused.
import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { parseConfig } from "../../src/shared/config/schema";
import { ALLOWED_USER, testConfig } from "../fixtures";
import { call, type FakeGitHub, fakeGitHub, login, mutating } from "./helpers";

let gh: FakeGitHub;
let cookie: string;

beforeEach(async () => {
  gh = fakeGitHub();
  ({ cookie } = await login(gh, ALLOWED_USER));
});

const nested = parseConfig({ ...testConfig, site: { ...testConfig.site, page_filename: "{parent}/{slug}.md", page_url: "/{parent}/{slug}/" } });
const ENV = { ALASIN_CONFIG_JSON: JSON.stringify(nested) };

const page = (slug: string, url: string, extra = "") => `---\ntitle: "${slug}"\nslug: "${slug}"\nurl: "${url}"\n${extra}---\n\nText.\n`;
const PDF = "%PDF-1.4 not really";

async function open(path: string) {
  return (await (await call(`/api/content/file?path=${encodeURIComponent(path)}`, { cookie }, ENV)).json()) as { content: string; sha: string };
}
async function shaOf(path: string) {
  return (await open(path)).sha;
}
function put(body: Record<string, unknown>) {
  return call("/api/content/file", { ...mutating(cookie, body), method: "PUT" }, ENV);
}
function move(body: Record<string, unknown>) {
  return call("/api/content/move", mutating(cookie, body), ENV);
}

/** event2026 (next to its folder) with a subpage, a bundle subpage with a PDF, a sub-subpage, and a draft to go under it. */
async function eventSite(own = false) {
  const parent = own ? "content/pages/event2026/event2026.md" : "content/pages/event2026.md";
  await gh.repo.write(parent, page("event2026", "/event2026/"));
  await gh.repo.write("content/pages/event2026/schedule.md", page("schedule", "/event2026/schedule/"));
  await gh.repo.write("content/pages/event2026/schedule/day1.md", page("day1", "/event2026/schedule/day1/"));
  await gh.repo.write("content/pages/event2026/venue/index.md", page("venue", "/event2026/venue/"));
  await gh.repo.write("content/pages/event2026/venue/map.pdf", PDF);
  await gh.repo.write("content/pages/event2026/history.md", page("history", "/old-history/"));
  await gh.repo.write("drafts/pages/01JABCDEFGHJKMNPQRSTVWXYZ0.md", `---\ntitle: "Food"\ndraftParent: "event2026/schedule"\n---\n\nText.\n`);
  return parent;
}

describe("pages under a parent page", () => {
  it("keeps a subpage in its parent's folder when its address changes", async () => {
    await eventSite();
    const path = "content/pages/event2026/schedule/day1.md";
    const res = await put({ path, content: page("first-day", "/x/"), sha: await shaOf(path), updateUrl: true });
    expect(await res.json()).toMatchObject({ path: "content/pages/event2026/schedule/first-day.md" });
    expect(gh.repo.files().get("content/pages/event2026/schedule/first-day.md")).toContain('url: "/event2026/schedule/first-day/"');
  });

  it("refuses the address of the page it's under", async () => {
    await eventSite();
    const path = "content/pages/event2026/schedule.md";
    const res = await put({ path, content: page("event2026", "/x/"), sha: await shaOf(path), updateUrl: true });
    expect(res.status).toBe(409);
  });

  for (const own of [false, true]) {
    it(`renames a page with what is under it (${own ? "event2026/event2026.md" : "event2026.md"})`, async () => {
      const parent = await eventSite(own);
      for (let i = 0; i < 20; i++) await gh.repo.write(`content/pages/event2026/talk${i}.md`, page(`talk${i}`, `/event2026/talk${i}/`));
      const sha = await shaOf(parent);
      const before = gh.repo.tokens.length;
      const res = await put({ path: parent, content: page("summer", "/event2026/"), sha, updateUrl: true });
      // Workers allow a request few subrequests: as many GitHub requests for 25 pages as for one.
      expect(gh.repo.tokens.length - before).toBeLessThanOrEqual(12);
      expect(res.status).toBe(200);
      const target = own ? "content/pages/summer/summer.md" : "content/pages/summer.md";
      expect(await res.json()).toMatchObject({ path: target });
      const files = gh.repo.files();
      expect([...files.keys()].filter((p) => p.includes("event2026"))).toEqual([]);
      expect(files.get(target)).toContain('url: "/summer/"');
      expect(files.get(target)).toContain('aliases: ["/event2026/"]');
      // Subpages follow, keeping their old address as an alias.
      expect(files.get("content/pages/summer/schedule.md")).toContain('url: "/summer/schedule/"');
      expect(files.get("content/pages/summer/schedule.md")).toContain('aliases: ["/event2026/schedule/"]');
      expect(files.get("content/pages/summer/schedule/day1.md")).toContain('url: "/summer/schedule/day1/"');
      expect(files.get("content/pages/summer/venue/index.md")).toContain('url: "/summer/venue/"');
      // A bundle's other files move unchanged; a url written by hand stays.
      expect(files.get("content/pages/summer/venue/map.pdf")).toBe(PDF);
      expect(files.get("content/pages/summer/history.md")).toContain('url: "/old-history/"');
      expect(files.get("content/pages/summer/history.md")).not.toContain("aliases");
      expect(files.get("content/pages/summer/talk19.md")).toContain('url: "/summer/talk19/"');
      // A draft to go under a moved page follows it.
      expect(files.get("drafts/pages/01JABCDEFGHJKMNPQRSTVWXYZ0.md")).toContain('draftParent: "summer/schedule"');
    });
  }

  it("doesn't rename a page without a slug field when only its date changes", async () => {
    await eventSite();
    const path = "content/pages/event2026.md";
    const text = `---\ntitle: "Event 2026"\ndate: 2026-01-01T00:00:00Z\nurl: "/event2026/"\n---\n\nText.\n`;
    await gh.repo.write(path, text);
    const res = await put({ path, content: text.replace("2026-01-01", "2026-02-01"), sha: await shaOf(path), updateUrl: true });
    expect(await res.json()).toMatchObject({ path });
    expect(gh.repo.files().get(path)).toContain('url: "/event2026/"');
    expect(gh.repo.files().has("content/pages/event2026/schedule.md")).toBe(true);
  });

  it("doesn't publish a draft under a page that no longer exists", async () => {
    await gh.repo.write("content/pages/about.md", page("about", "/about/"));
    const id = "01JABCDEFGHJKMNPQRSTVWXYZ1";
    const draft = `drafts/pages/${id}.md`;
    const shaInRepo = (path: string) => gh.repo.trees.get(gh.repo.lastCommit().tree)!.get(path)!;
    const publish = () => call(`/api/drafts/page/${id}/publish`, mutating(cookie, { sha: shaInRepo(draft) }), ENV);
    await gh.repo.write(draft, `---\ntitle: "Food"\ndraftParent: "gone"\n---\n\nText.\n`);
    let res = await publish();
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: "no_parent" });
    await gh.repo.write(draft, `---\ntitle: "Food"\ndraftParent: "about"\n---\n\nText.\n`);
    res = await publish();
    expect(await res.json()).toMatchObject({ path: "content/pages/about/food.md" });
  });

  it("refuses to rename a page onto a folder that already exists", async () => {
    const parent = await eventSite();
    await gh.repo.write("content/pages/summer/other.md", page("other", "/summer/other/"));
    const before = gh.repo.head;
    const res = await put({ path: parent, content: page("summer", "/event2026/"), sha: await shaOf(parent), updateUrl: true });
    expect(res.status).toBe(409);
    expect(gh.repo.head).toBe(before);
  });

  it("refuses while someone else is editing a page under it", async () => {
    const parent = await eventSite();
    await env.LOCKS.get(env.LOCKS.idFromName("locks")).acquire("file:content/pages/event2026/schedule.md", "tab-other0", { uid: 9, login: "jane", name: "Jane Doe" }, 180_000);
    const res = await put({ path: parent, content: page("summer", "/event2026/"), sha: await shaOf(parent), updateUrl: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "locked" });
    await env.LOCKS.get(env.LOCKS.idFromName("locks")).release("file:content/pages/event2026/schedule.md", "tab-other0");
  });

  it("moves a page under another page, and back to the top level", async () => {
    await eventSite();
    await gh.repo.write("content/pages/about.md", page("about", "/about/"));
    const path = "content/pages/event2026/schedule.md";
    let res = await move({ path, sha: await shaOf(path), parent: "about" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ path: "content/pages/about/schedule.md" });
    let files = gh.repo.files();
    expect(files.get("content/pages/about/schedule.md")).toContain('url: "/about/schedule/"');
    expect(files.get("content/pages/about/schedule/day1.md")).toContain('url: "/about/schedule/day1/"');
    expect(files.get("drafts/pages/01JABCDEFGHJKMNPQRSTVWXYZ0.md")).toContain('draftParent: "about/schedule"');
    expect(gh.repo.lastCommit().message).toBe("Move page: schedule under about");

    res = await move({ path: "content/pages/about/schedule.md", sha: await shaOf("content/pages/about/schedule.md"), parent: "" });
    expect(await res.json()).toMatchObject({ path: "content/pages/schedule.md" });
    files = gh.repo.files();
    expect(files.get("content/pages/schedule.md")).toContain('url: "/schedule/"');
    expect(files.get("content/pages/schedule/day1.md")).toContain('url: "/schedule/day1/"');
  });

  it("moves a page bundle with its files", async () => {
    await eventSite();
    await gh.repo.write("content/pages/about.md", page("about", "/about/"));
    const path = "content/pages/event2026/venue/index.md";
    const res = await move({ path, sha: await shaOf(path), parent: "about" });
    expect(await res.json()).toMatchObject({ path: "content/pages/about/venue/index.md" });
    expect(gh.repo.files().get("content/pages/about/venue/map.pdf")).toBe(PDF);
    expect(gh.repo.files().has("content/pages/event2026/venue/map.pdf")).toBe(false);
  });

  it("refuses to move a page under itself, under a page that isn't there, or under a page of its own name", async () => {
    const parent = await eventSite();
    const sha = await shaOf(parent);
    expect((await move({ path: parent, sha, parent: "event2026/schedule" })).status).toBe(409);
    expect((await move({ path: parent, sha, parent: "nowhere" })).status).toBe(404);
    expect((await move({ path: parent, sha, parent: "../x" })).status).toBe(400);
    // A bundle's folder holds its resources, not pages.
    await gh.repo.write("content/pages/about.md", page("about", "/about/"));
    expect((await move({ path: "content/pages/about.md", sha: await shaOf("content/pages/about.md"), parent: "event2026/venue" })).status).toBe(404);
    await gh.repo.write("content/pages/schedule.md", page("schedule", "/schedule/"));
    const path = "content/pages/event2026/schedule/day1.md";
    expect((await move({ path, sha: await shaOf(path), parent: "schedule" })).status).toBe(200);
    const twin = "content/pages/about/event2026.md";
    await gh.repo.write(twin, page("event2026", "/about/event2026/"));
    expect((await move({ path: twin, sha: await shaOf(twin), parent: "event2026" })).status).toBe(409);
  });

  it("refuses to unpublish, archive or delete a page with pages under it", async () => {
    const parent = await eventSite();
    const sha = await shaOf(parent);
    for (const action of ["unpublish", "archive"]) {
      const res = await call("/api/lifecycle", mutating(cookie, { action, path: parent, sha }), ENV);
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ error: "has_subpages" });
    }
    const res = await call("/api/bin/delete", mutating(cookie, { path: parent, sha }), ENV);
    expect(res.status).toBe(409);
    // A page without any is deleted as before.
    const leaf = "content/pages/event2026/history.md";
    expect((await call("/api/bin/delete", mutating(cookie, { path: leaf, sha: await shaOf(leaf) }), ENV)).status).toBe(200);
  });
});
