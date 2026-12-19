// SPDX-License-Identifier: MIT
// Menu entries for pages (`[site] page_menu`) kept by publishing, saving,
// moving and republishing; and a site without it left exactly as it was.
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

const site = { ...testConfig.site, page_filename: "{parent}/{slug}.md", page_url: "/{parent}/{slug}/" };
const WITH = { ALASIN_CONFIG_JSON: JSON.stringify(parseConfig({ ...testConfig, site: { ...site, page_menu: "main" } })) };
const WITHOUT = { ALASIN_CONFIG_JSON: JSON.stringify(parseConfig({ ...testConfig, site })) };

const page = (slug: string, url: string, extra = "") => `---\ntitle: "${slug}"\nslug: "${slug}"\nurl: "${url}"\n${extra}---\n\nText.\n`;
const shaOf = (path: string) => gh.repo.trees.get(gh.repo.lastCommit().tree)!.get(path)!;
const file = (path: string) => gh.repo.files().get(path)!;
const put = (env: typeof WITH, body: Record<string, unknown>) => call("/api/content/file", { ...mutating(cookie, body), method: "PUT" }, env);

async function eventSite(menus = "") {
  await gh.repo.write("content/pages/event2026.md", page("event2026", "/event2026/", menus));
  await gh.repo.write("content/pages/event2026/schedule.md", page("schedule", "/event2026/schedule/", menus));
  await gh.repo.write("content/pages/event2026/schedule/day1.md", page("day1", "/event2026/schedule/day1/"));
  await gh.repo.write("content/pages/about.md", page("about", "/about/"));
}

describe("menu entries for pages", () => {
  it("gives a published draft its entry under the page it goes under", async () => {
    await eventSite();
    const id = "01JABCDEFGHJKMNPQRSTVWXYZ0";
    await gh.repo.write(`drafts/pages/${id}.md`, `---\ntitle: "Food"\ndraftParent: "event2026"\n---\n\nText.\n`);
    const res = await call(`/api/drafts/page/${id}/publish`, mutating(cookie, { sha: shaOf(`drafts/pages/${id}.md`) }), WITH);
    expect(await res.json()).toMatchObject({ path: "content/pages/event2026/food.md" });
    expect(file("content/pages/event2026/food.md")).toContain("menus:\n  main:\n    identifier: \"p_event2026__food\"\n    parent: \"p_event2026\"\n    weight: 40\n");
  });

  it("gives a page its entry when it's saved, and takes the pages under it out with it", async () => {
    await eventSite();
    // Saved: its entry, and those under it get theirs too.
    let res = await put(WITH, { path: "content/pages/event2026.md", content: page("event2026", "/event2026/"), sha: shaOf("content/pages/event2026.md") });
    expect(res.status).toBe(200);
    expect(file("content/pages/event2026.md")).toContain('identifier: "p_event2026"');
    expect(file("content/pages/event2026/schedule/day1.md")).toContain('identifier: "p_event2026__schedule__day1"\n    parent: "p_event2026__schedule"');

    // Left out: so are the pages under it, with `{}` keeping a cascade off them.
    res = await put(WITH, {
      path: "content/pages/event2026.md",
      content: file("content/pages/event2026.md").replace("---\n\nText", "menuHidden: true\n---\n\nText"),
      sha: shaOf("content/pages/event2026.md"),
    });
    expect(res.status).toBe(200);
    expect(file("content/pages/event2026.md")).toContain("menus: {}");
    expect(file("content/pages/event2026/schedule.md")).toContain("menus: {}");
    expect(file("content/pages/event2026/schedule/day1.md")).toContain("menus: {}");
    expect(gh.repo.lastCommit().message).toBe("Update page: event2026");

    // Back in: they return too.
    await put(WITH, {
      path: "content/pages/event2026.md",
      content: file("content/pages/event2026.md").replace("menuHidden: true\n", ""),
      sha: shaOf("content/pages/event2026.md"),
    });
    expect(file("content/pages/event2026/schedule/day1.md")).toContain('parent: "p_event2026__schedule"');
  });

  it("renames the entries of a page and the pages under it when it moves", async () => {
    await eventSite();
    const res = await put(WITH, { path: "content/pages/event2026.md", content: page("summer", "/event2026/"), sha: shaOf("content/pages/event2026.md"), updateUrl: true });
    expect(await res.json()).toMatchObject({ path: "content/pages/summer.md" });
    expect(file("content/pages/summer.md")).toContain('identifier: "p_summer"');
    expect(file("content/pages/summer/schedule.md")).toContain('identifier: "p_summer__schedule"\n    parent: "p_summer"');
    expect(file("content/pages/summer/schedule/day1.md")).toContain('identifier: "p_summer__schedule__day1"\n    parent: "p_summer__schedule"');

    // Moved under another page.
    const move = await call("/api/content/move", mutating(cookie, { path: "content/pages/summer/schedule.md", sha: shaOf("content/pages/summer/schedule.md"), parent: "about" }), WITH);
    expect(move.status).toBe(200);
    expect(file("content/pages/about/schedule.md")).toContain('identifier: "p_about__schedule"\n    parent: "p_about"');
    expect(file("content/pages/about/schedule/day1.md")).toContain('identifier: "p_about__schedule__day1"\n    parent: "p_about__schedule"');
  });

  it("gives a republished page its entry", async () => {
    await gh.repo.write("content/pages/event2026.md", page("event2026", "/event2026/"));
    await gh.repo.write("archive/content/pages/event2026/old.md", page("old", "/event2026/old/"));
    const res = await call("/api/lifecycle", mutating(cookie, { action: "republish", path: "archive/content/pages/event2026/old.md", sha: shaOf("archive/content/pages/event2026/old.md") }), WITH);
    expect(res.status).toBe(200);
    expect(file("content/pages/event2026/old.md")).toContain('identifier: "p_event2026__old"\n    parent: "p_event2026"');
  });

  it("changes no menus without page_menu", async () => {
    const menus = "menu: main\nmenuHidden: true\n";
    await eventSite(menus);
    await gh.repo.write("archive/content/pages/event2026/old.md", page("old", "/event2026/old/", menus));
    const unchanged = (path: string) => expect(file(path)).toContain(menus);

    // A save, a republish, a rename with the pages under it and a move.
    const text = page("event2026", "/event2026/", menus);
    expect((await put(WITHOUT, { path: "content/pages/event2026.md", content: text, sha: shaOf("content/pages/event2026.md") })).status).toBe(200);
    unchanged("content/pages/event2026.md");
    expect(file("content/pages/event2026.md")).not.toContain("menus:");
    // Republished before the rename below: once event2026 is gone, it has no page to go under.
    expect((await call("/api/lifecycle", mutating(cookie, { action: "republish", path: "archive/content/pages/event2026/old.md", sha: shaOf("archive/content/pages/event2026/old.md") }), WITHOUT)).status).toBe(200);
    unchanged("content/pages/event2026/old.md");
    await put(WITHOUT, { path: "content/pages/event2026.md", content: page("summer", "/event2026/", menus), sha: shaOf("content/pages/event2026.md"), updateUrl: true });
    unchanged("content/pages/summer.md");
    unchanged("content/pages/summer/schedule.md");
    const before = file("content/pages/summer/schedule.md");
    await call("/api/content/move", mutating(cookie, { path: "content/pages/summer/schedule.md", sha: shaOf("content/pages/summer/schedule.md"), parent: "about" }), WITHOUT);
    // Moved: only its address and lastmod change; the rest, menus included, byte for byte.
    const rest = (text: string) => text.replace(/^(url|aliases|lastmod): .*\n/gm, "");
    expect(rest(file("content/pages/about/schedule.md"))).toBe(rest(before));
  });
});
