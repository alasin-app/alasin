// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { parseConfig } from "../../src/shared/config/schema";
import { parseFields, setFields, splitFrontMatter } from "../../src/shared/frontmatter";
import { menuChanges, menuIdentifier, menusOf, type MenuPages } from "../../src/shared/page-menu";
import { testConfig } from "../fixtures";

const config = parseConfig({ ...testConfig, site: { ...testConfig.site, page_filename: "{parent}/{slug}.md", page_menu: "main" } });
const fields = (yaml: string) => parseFields("yaml", yaml);
const entry = (changes: [string, unknown][]) => (changes[0]?.[1] as Record<string, unknown> | undefined) ?? null;

describe("menu entries for pages", () => {
  it("names entries after the page's folder, as Hugo allows", () => {
    expect(menuIdentifier("event2026")).toBe("p_event2026");
    expect(menuIdentifier("event-2026/schedule")).toBe("p_event_2026__schedule");
    expect(menuIdentifier("2026/sää")).toBe("p_2026__s__");
  });

  it("puts a page under the nearest page above it", () => {
    const pages: MenuPages = new Map([["event2026", false]]);
    expect(entry(menuChanges(config, "event2026.md", fields('title: "E"'), pages))).toEqual({ main: { identifier: "p_event2026", weight: 40 } });
    expect(entry(menuChanges(config, "event2026/schedule.md", fields('title: "S"'), pages))).toEqual({
      main: { identifier: "p_event2026__schedule", parent: "p_event2026", weight: 40 },
    });
    // The folder's own page and a bundle.
    expect(entry(menuChanges(config, "event2026/event2026.md", fields(""), pages))).toEqual({ main: { identifier: "p_event2026", weight: 40 } });
    expect(entry(menuChanges(config, "event2026/venue/index.md", fields(""), pages))).toEqual({
      main: { identifier: "p_event2026__venue", parent: "p_event2026", weight: 40 },
    });
    // A folder without a page of its own (a section) is skipped: never a parent Hugo would make up.
    expect(entry(menuChanges(config, "about/history.md", fields(""), new Map()))).toEqual({ main: { identifier: "p_about__history", weight: 40 } });
    expect(entry(menuChanges(config, "event2026/x/day1.md", fields(""), pages))).toEqual({
      main: { identifier: "p_event2026__x__day1", parent: "p_event2026", weight: 40 },
    });
  });

  it("leaves out a hidden page, and the pages under one, keeping a cascade off them", () => {
    const pages: MenuPages = new Map([["event2026", true]]);
    expect(entry(menuChanges(config, "event2026.md", fields("menuHidden: true"), pages))).toEqual({});
    expect(entry(menuChanges(config, "event2026/schedule.md", fields("menus:\n  main:\n    identifier: x\n  footer:\n    weight: 2"), pages))).toEqual({
      footer: { weight: 2 },
    });
  });

  it("keeps the rest of an entry and the other menus, and changes nothing that is right", () => {
    const pages: MenuPages = new Map();
    const own = fields('menus:\n  main:\n    name: "Short"\n    weight: 5\n  footer:\n    weight: 1');
    expect(entry(menuChanges(config, "about.md", own, pages))).toEqual({ main: { identifier: "p_about", weight: 5, name: "Short" }, footer: { weight: 1 } });
    expect(menuChanges(config, "about.md", fields("menus:\n  main:\n    identifier: p_about\n    weight: 5"), pages)).toEqual([]);
  });

  it("reads Hugo's other forms and writes them back under the same key", () => {
    expect(menusOf(fields("menu: main"))).toEqual({ key: "menu", map: { main: {} } });
    expect(menusOf(fields("menus: [main, footer]"))).toEqual({ key: "menus", map: { main: {}, footer: {} } });
    expect(menuChanges(config, "about.md", fields("menu: [main, footer]"), new Map())).toEqual([
      ["menu", { main: { identifier: "p_about", weight: 40 }, footer: {} }],
    ]);
  });

  it("does nothing without page_menu", () => {
    const off = parseConfig({ ...testConfig, site: { ...testConfig.site, page_filename: "{parent}/{slug}.md" } });
    expect(menuChanges(off, "event2026/schedule.md", fields("menuHidden: true"), new Map([["event2026", false]]))).toEqual([]);
  });

  it("is only for sites with {parent}", () => {
    expect(() => parseConfig({ ...testConfig, site: { ...testConfig.site, page_menu: "main" } })).toThrow(/page_menu needs \{parent\}/);
  });

  it("writes a menu as a YAML block and a TOML inline table, and reads it back", () => {
    const value = { main: { identifier: "p_a__b", parent: "p_a", weight: 40 }, footer: {} };
    const yaml = setFields("yaml", 'title: "A"\nmenus:\n  main:\n    weight: 1\ndate: 2026-01-01', [["menus", value]]);
    expect(yaml).toBe('title: "A"\nmenus:\n  main:\n    identifier: "p_a__b"\n    parent: "p_a"\n    weight: 40\n  footer: {}\ndate: 2026-01-01');
    expect(parseFields("yaml", yaml).get("menus")).toEqual(value);
    // TOML: a menu written as tables is replaced by one inline field.
    const toml = setFields("toml", 'title = "A"\n\n[menus.main]\nweight = 1\n\n[params]\nx = 1', [["menus", value]]);
    expect(toml).toBe('title = "A"\nmenus = { main = { identifier = "p_a__b", parent = "p_a", weight = 40 }, footer = {} }\n\n[params]\nx = 1');
    expect(parseFields("toml", toml).get("menus")).toEqual(value);
    expect(splitFrontMatter(`+++\n${toml}\n+++\n`)).not.toBeNull();
  });
});
