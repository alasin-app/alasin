// SPDX-License-Identifier: MIT
//
// Menu entries for pages (`[site] page_menu`), nested by parent page: Alasin
// keeps an entry in each page's front matter, so any theme with nested menus
// shows the page tree.
//
//   menus:
//     main:
//       identifier: p_event2026__schedule
//       parent: p_event2026
//       weight: 40
//
// What Hugo does, and so what is written (checked with Hugo 0.168):
// - `parent` names another entry's `identifier`. A parent that doesn't exist
//   isn't ignored: Hugo makes up a top-level entry named after it. So `parent`
//   is the nearest page above that exists (by folder), never a folder alone.
// - A page's own `menus`, even `{}`, keeps a section's cascaded `menus` off it.
//   A page left out (`menuHidden: true`) keeps `menus` without this menu's
//   entry, `{}` if nothing else is left, so a cascade can't put it back.
// - A page under a page that is left out is left out too: its entry would
//   name a parent that isn't in the menu.
// - Hugo also reads `menu`, and a menu name or a list of names for either:
//   they are read as entries, and written back as a map under the same key.
//
// Nothing here is used unless `[site] page_menu` is set.

import type { AlasinConfig } from "./config/schema";
import { pageHome } from "./page-parent";

/** The front matter field that leaves a page out of the menu. */
export const MENU_HIDDEN = "menuHidden";

type Entry = Record<string, unknown>;

/** A folder as a Hugo menu identifier: a letter, then letters, digits and underscores (`/` as `__`). */
export function menuIdentifier(folder: string): string {
  return `p_${folder.replaceAll("/", "__").replace(/[^A-Za-z0-9_]/g, "_")}`;
}

const isMap = (v: unknown): v is Entry => typeof v === "object" && v !== null && !Array.isArray(v);

/** A page's menus (`menus`, or Hugo's other spelling `menu`) as menu → entry, and the key that holds them. */
export function menusOf(fields: Map<string, unknown>): { key: "menus" | "menu"; map: Record<string, Entry> } | null {
  for (const key of ["menus", "menu"] as const) {
    if (!fields.has(key)) continue;
    const v = fields.get(key);
    const map: Record<string, Entry> = {};
    if (typeof v === "string") map[v] = {};
    else if (Array.isArray(v)) for (const name of v) map[String(name)] = {};
    else if (isMap(v)) for (const [name, entry] of Object.entries(v)) map[name] = isMap(entry) ? { ...entry } : {};
    return { key, map };
  }
  return null;
}

/** Whether a page is left out of the menu (`menuHidden: true`). */
export const isMenuHidden = (fields: Map<string, unknown>): boolean => fields.get(MENU_HIDDEN) === true;

/** The pages around a page that decide its entry: each page's own folder → whether it is left out. */
export type MenuPages = Map<string, boolean>;

const up = (folder: string) => folder.slice(0, Math.max(0, folder.lastIndexOf("/")));

/** The folders above a page's own, nearest first. */
export function ancestorFolders(rel: string): string[] {
  const out: string[] = [];
  for (let f = up(pageHome(rel)); f; f = up(f)) out.push(f);
  return out;
}

function same(a: unknown, b: unknown): boolean {
  if (isMap(a) && isMap(b)) {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => k in b && same(a[k], b[k]));
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  return a === b;
}

/**
 * The front matter changes that give the page at `rel` (below `pages_dir`)
 * its entry in `[site] page_menu`, or take it out; [] if it already is as it
 * should be, or the setting is off. `pages` must hold every page above it.
 */
export function menuChanges(config: AlasinConfig, rel: string, fields: Map<string, unknown>, pages: MenuPages): [string, unknown][] {
  const menu = config.site.page_menu;
  if (!menu) return [];
  let inMenu = !isMenuHidden(fields);
  let parent: string | undefined;
  for (const folder of ancestorFolders(rel)) {
    if (!pages.has(folder)) continue;
    if (pages.get(folder)) inMenu = false;
    parent ??= menuIdentifier(folder);
  }

  const current = menusOf(fields);
  const key = current?.key ?? "menus";
  const map: Record<string, Entry> = { ...(current?.map ?? {}) };
  if (inMenu) {
    const { identifier: _id, parent: _parent, weight, ...rest } = map[menu] ?? {};
    map[menu] = {
      identifier: menuIdentifier(pageHome(rel)),
      ...(parent ? { parent } : {}),
      weight: typeof weight === "number" ? weight : config.site.page_menu_weight,
      ...rest,
    };
  } else {
    // Left out: the field stays, `{}` if nothing else is in it, so a cascade can't put the page back.
    delete map[menu];
  }
  return current && same(current.map, map) && same(fields.get(key), map) ? [] : [[key, map]];
}
