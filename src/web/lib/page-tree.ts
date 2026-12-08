// SPDX-License-Identifier: MIT
//
// The Pages list as a tree: a page's subpages follow it, one level deeper,
// siblings by title. A page's parent is found by folder, as for *Under*
// (page-parent.ts): `event2026.md` or `event2026/event2026.md` is the parent of
// `event2026/schedule.md`. A draft page goes under the page its `draftParent`
// names. A page whose parent isn't in the list goes under its nearest
// ancestor that is, or at the top level (a filtered list; a folder without a
// page of its own, such as a Hugo section).

import { pageParent, subpageFolder } from "../../shared/page-parent";
import type { ContentItem } from "./content-index";

export interface TreeRow {
  item: ContentItem;
  depth: number;
}

/** The page's path below `pages_dir` (published or archived), or null for a draft or anything else. */
function relOf(item: ContentItem, pagesDir: string, archiveDir: string): string | null {
  for (const prefix of [`${pagesDir}/`, `${archiveDir}/${pagesDir}/`]) {
    if (item.path.startsWith(prefix)) return item.path.slice(prefix.length);
  }
  return null;
}

const up = (folder: string) => folder.slice(0, Math.max(0, folder.lastIndexOf("/")));

/** Pages in tree order, each with its depth. */
export function pageTree(items: ContentItem[], pagesDir: string, archiveDir: string): TreeRow[] {
  const byFolder = new Map<string, ContentItem>();
  const parentFolder = new Map<ContentItem, string>();
  for (const item of items) {
    const rel = relOf(item, pagesDir, archiveDir);
    if (rel === null) {
      parentFolder.set(item, item.draftParent ?? "");
      continue;
    }
    parentFolder.set(item, pageParent(rel));
    const own = subpageFolder(rel);
    // The published page wins over an archived one of the same folder.
    if (own !== null && (!byFolder.has(own) || byFolder.get(own)!.state === "archived")) byFolder.set(own, item);
  }

  const children = new Map<ContentItem | null, ContentItem[]>();
  for (const item of items) {
    let folder = parentFolder.get(item)!;
    let parent: ContentItem | null = null;
    while (folder) {
      const found = byFolder.get(folder);
      if (found && found !== item) {
        parent = found;
        break;
      }
      folder = up(folder);
    }
    children.set(parent, [...(children.get(parent) ?? []), item]);
  }

  const out: TreeRow[] = [];
  const seen = new Set<ContentItem>();
  const walk = (parent: ContentItem | null, depth: number) => {
    for (const item of (children.get(parent) ?? []).sort((a, b) => a.title.localeCompare(b.title))) {
      if (seen.has(item)) continue;
      seen.add(item);
      out.push({ item, depth });
      walk(item, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
