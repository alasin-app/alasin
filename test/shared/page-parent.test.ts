import { describe, expect, it } from "vitest";
import { fillParent, pageName, pageParent, pageParentOf, placedPage, subpageFolder, usesParent, validParent, within } from "../../src/shared/page-parent";
import { aliasesAfter } from "../../src/shared/publish";

describe("pages under a parent page", () => {
  it("finds a page's parent folder from its path", () => {
    expect(pageParent("about.md")).toBe("");
    expect(pageParent("event2026.md")).toBe("");
    // The folder's own page is the parent, not a subpage.
    expect(pageParent("event2026/event2026.md")).toBe("");
    expect(pageParent("event2026/index.md")).toBe("");
    expect(pageParent("event2026/schedule.md")).toBe("event2026");
    expect(pageParent("event2026/venue/index.md")).toBe("event2026");
    expect(pageParent("event2026/venue/venue.md")).toBe("event2026");
    expect(pageParent("docs/guide/install.md")).toBe("docs/guide");
    expect(pageParentOf("content/pages", "content/pages/event2026/schedule.md")).toBe("event2026");
    expect(pageParentOf("content/pages", "content/posts/event2026/schedule.md")).toBe("");
  });

  it("puts subpages in the folder named after the page, never in a bundle", () => {
    expect(subpageFolder("event2026.md")).toBe("event2026");
    expect(subpageFolder("event2026/event2026.md")).toBe("event2026");
    expect(subpageFolder("event2026/schedule.md")).toBe("event2026/schedule");
    expect(subpageFolder("event2026/venue/index.md")).toBeNull();
    expect(subpageFolder("index.md")).toBeNull();
  });

  it("fills {parent}, leaving no doubled or leading slash at the top level", () => {
    expect(fillParent("{parent}/{slug}.md", "event2026")).toBe("event2026/{slug}.md");
    expect(fillParent("{parent}/{slug}.md", "")).toBe("/{slug}.md");
    expect(fillParent("/{parent}/{slug}/", "")).toBe("/{slug}/");
    expect(fillParent("/{parent}/{slug}/", "docs/guide")).toBe("/docs/guide/{slug}/");
    expect(usesParent("{parent}/{slug}.md")).toBe(true);
    expect(usesParent("{slug}.md")).toBe(false);
  });

  it("accepts only relative parent folders", () => {
    for (const ok of ["", "event2026", "docs/guide"]) expect(validParent(ok)).toBe(true);
    for (const bad of ["/abs", "a//b", "a/../b", "..", ".", "a/", " a", "a\\b", "a\nb"]) expect(validParent(bad)).toBe(false);
  });

  it("places a page under another parent in the shape it has", () => {
    expect(pageName("event2026/schedule.md")).toBe("schedule");
    expect(pageName("event2026/event2026.md")).toBe("event2026");
    expect(pageName("event2026/venue/index.md")).toBe("venue");
    expect(placedPage("event2026/schedule.md", "about", "schedule")).toBe("about/schedule.md");
    expect(placedPage("event2026/schedule.md", "", "schedule")).toBe("schedule.md");
    expect(placedPage("event2026/event2026.md", "docs", "summer")).toBe("docs/summer/summer.md");
    expect(placedPage("event2026/venue/index.md", "about", "venue")).toBe("about/venue/index.md");
  });

  it("tells a folder and the ones below it from a sibling of the same prefix", () => {
    expect(within("a", "a")).toBe(true);
    expect(within("a/b", "a")).toBe(true);
    expect(within("a-b", "a")).toBe(false);
  });

  it("keeps an old address as an alias once", () => {
    expect(aliasesAfter(undefined, "/old/", "/new/")).toEqual(["/old/"]);
    expect(aliasesAfter(["/old/", "/new/"], "/old/", "/new/")).toEqual(["/old/"]);
  });
});
