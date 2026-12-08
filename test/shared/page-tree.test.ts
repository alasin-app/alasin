// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import type { ContentItem } from "../../src/web/lib/content-index";
import { pageTree } from "../../src/web/lib/page-tree";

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
});
