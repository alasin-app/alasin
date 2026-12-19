// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import type { ContentItem } from "../../src/web/lib/content-index";
import { draftsUnder, pageTree, withDraftChoices } from "../../src/web/lib/page-tree";

const item = (path: string, title: string, extra: Partial<ContentItem> = {}): ContentItem => ({
  path,
  sha: "s",
  kind: "page",
  state: "published",
  title,
  date: "",
  time: NaN,
  slug: "",
  categories: [],
  tags: [],
  author: "",
  text: "",
  ...extra,
});

const rows = (items: ContentItem[]) => pageTree(items, "content/pages", "archive").map((r) => `${"  ".repeat(r.depth)}${r.item.title}`);

describe("the Pages list as a tree", () => {
  it("puts subpages under their page, siblings by title", () => {
    expect(
      rows([
        item("content/pages/venue.md", "Venue"),
        item("content/pages/event2026/schedule.md", "Schedule"),
        item("content/pages/event2026.md", "Event 2026"),
        item("content/pages/event2026/schedule/day1.md", "Day 1"),
        item("content/pages/event2026/info/index.md", "Info"),
        item("content/pages/about.md", "About"),
      ]),
    ).toEqual(["About", "Event 2026", "  Info", "  Schedule", "    Day 1", "Venue"]);
  });

  it("knows a folder's own page (event2026/event2026.md)", () => {
    expect(rows([item("content/pages/event2026/schedule.md", "Schedule"), item("content/pages/event2026/event2026.md", "Event 2026")])).toEqual([
      "Event 2026",
      "  Schedule",
    ]);
  });

  it("shows a draft under the page it is to go under", () => {
    expect(
      rows([
        item("content/pages/event2026.md", "Event 2026"),
        item("drafts/pages/01JABCDEFGHJKMNPQRSTVWXYZ0.md", "Food", { state: "draft", draftParent: "event2026" }),
        item("drafts/pages/01JABCDEFGHJKMNPQRSTVWXYZ1.md", "Loose", { state: "draft" }),
      ]),
    ).toEqual(["Event 2026", "  Food", "Loose"]);
  });

  it("goes up to the nearest page shown, or the top level", () => {
    // Filtered: Schedule isn't shown, Day 1 goes under Event 2026.
    expect(rows([item("content/pages/event2026.md", "Event 2026"), item("content/pages/event2026/schedule/day1.md", "Day 1")])).toEqual(["Event 2026", "  Day 1"]);
    // A Hugo section (about/_index.md) isn't a page: its pages are at the top level.
    expect(rows([item("content/pages/about/team.md", "Team"), item("content/pages/about/history.md", "History")])).toEqual(["History", "Team"]);
  });

  it("places archived pages by where they came from", () => {
    expect(rows([item("content/pages/event2026.md", "Event 2026"), item("archive/content/pages/event2026/old.md", "Old", { state: "archived" })])).toEqual([
      "Event 2026",
      "  Old",
    ]);
  });
  it("puts a draft page under the draft page it goes under (draft:<draftId>)", () => {
    const [a, b] = ["01JABCDEFGHJKMNPQRSTVWXYZ0", "01JABCDEFGHJKMNPQRSTVWXYZ1"];
    expect(
      rows([
        item(`drafts/pages/${b}.md`, "Schedule", { state: "draft", draftId: b, draftParent: `draft:${a}` }),
        item(`drafts/pages/${a}.md`, "Event", { state: "draft", draftId: a, draftParent: "about" }),
        item("content/pages/about.md", "About"),
        // Its draft parent isn't in the list: the top level.
        item("drafts/pages/01JABCDEFGHJKMNPQRSTVWXYZ2.md", "Lost", { state: "draft", draftParent: "draft:01JABCDEFGHJKMNPQRSTVWXYZ9" }),
      ]),
    ).toEqual(["About", "  Event", "    Schedule", "Lost"]);
  });
});

describe("the Under choices of a draft page", () => {
  const ids = ["01JABCDEFGHJKMNPQRSTVWXYZ0", "01JABCDEFGHJKMNPQRSTVWXYZ1", "01JABCDEFGHJKMNPQRSTVWXYZ2", "01JABCDEFGHJKMNPQRSTVWXYZ3", "01JABCDEFGHJKMNPQRSTVWXYZ4"] as const;
  const d = (i: number, title: string, draftParent?: string) =>
    item(`drafts/pages/${ids[i]}.md`, title, { state: "draft", draftId: ids[i], ...(draftParent !== undefined ? { draftParent } : {}) });
  // Event (under About) › Schedule › Day 1; Venue at the top level; Lost under a draft that's gone.
  const drafts = [d(0, "Event", "about"), d(1, "Schedule", `draft:${ids[0]}`), d(2, "Day 1", `draft:${ids[1]}`), d(3, "Venue"), d(4, "Lost", "draft:01JABCDEFGHJKMNPQRSTVWXYZ9")];
  const published = [
    { folder: "about", title: "About", depth: 0 },
    { folder: "about/team", title: "Team", depth: 1 },
  ];
  const show = (rows: { value: string; title: string; depth: number; draft: boolean }[]) => rows.map((r) => `${"  ".repeat(r.depth)}${r.title}${r.draft ? " (draft)" : ""}`);

  it("lists each draft page after the page it goes under, one level deeper", () => {
    expect(show(withDraftChoices(published, drafts, "01JABCDEFGHJKMNPQRSTVWXYZZ"))).toEqual([
      "About",
      "  Event (draft)",
      "    Schedule (draft)",
      "      Day 1 (draft)",
      "  Team",
      "Lost (draft)",
      "Venue (draft)",
    ]);
    expect(withDraftChoices(published, drafts, "01JABCDEFGHJKMNPQRSTVWXYZZ").find((r) => r.title === "Schedule")!.value).toBe(`draft:${ids[1]}`);
  });

  it("leaves out the draft itself and every draft under it", () => {
    expect(show(withDraftChoices(published, drafts, ids[0]))).toEqual(["About", "  Team", "Lost (draft)", "Venue (draft)"]);
    expect(show(withDraftChoices(published, drafts, ids[1]))).toEqual(["About", "  Event (draft)", "  Team", "Lost (draft)", "Venue (draft)"]);
  });

  it("finds the drafts under a draft, nested ones included, even if draftParent loops", () => {
    expect(draftsUnder(drafts, ids[0]).map((x) => x.title)).toEqual(["Schedule", "Day 1"]);
    const loop = [d(0, "A", `draft:${ids[1]}`), d(1, "B", `draft:${ids[0]}`)];
    expect(draftsUnder(loop, ids[0]).map((x) => x.title)).toEqual(["B"]);
  });
});
