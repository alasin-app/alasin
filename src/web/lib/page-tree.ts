// SPDX-License-Identifier: MIT
//
// The Pages list as a tree: a page's subpages follow it, one level deeper,
// siblings by title. A page's parent is found by folder, as for *Under*
// (page-parent.ts): `event2026.md` or `event2026/event2026.md` is the parent of
// `event2026/schedule.md`. A draft page goes under the page its `draftParent`
// names: a folder, or another draft page by its draft ID (`draft:<draftId>`). A page whose parent isn't in the list goes under its nearest
// ancestor that is, or at the top level (a filtered list; a folder without a
// page of its own, such as a Hugo section).

import { pageParent, subpageFolder } from "../../shared/page-parent";
import { draftParentRef, parentDraftOf } from "../../shared/publish";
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

  const byDraftId = new Map<string, ContentItem>();
  for (const item of items) if (item.state === "draft" && item.draftId) byDraftId.set(item.draftId, item);

  const children = new Map<ContentItem | null, ContentItem[]>();
  for (const item of items) {
    let folder = parentFolder.get(item)!;
    let parent: ContentItem | null = null;
    // Under another draft page (top level if it isn't in the list).
    const draftParent = parentDraftOf(folder);
    if (draftParent !== null) {
      const found = byDraftId.get(draftParent);
      parent = found && found !== item ? found : null;
      folder = "";
    }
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

/** The draft pages under the draft `id`, nested ones included (`draftParent: draft:<draftId>`). */
export function draftsUnder(drafts: ContentItem[], id: string): ContentItem[] {
  const out: ContentItem[] = [];
  const seen = new Set([id]);
  for (let i = -1; i < out.length; i++) {
    const parent = draftParentRef(i < 0 ? id : out[i]!.draftId!);
    for (const d of drafts) {
      if (d.draftParent !== parent || !d.draftId || seen.has(d.draftId)) continue;
      seen.add(d.draftId);
      out.push(d);
    }
  }
  return out;
}

/**
 * The *Under* choices of a draft page: the published pages (`choices`), and
 * the other draft pages (`draft:<draftId>`), each after the page it goes
 * under. Not the draft itself or a draft under it.
 */
export function withDraftChoices(
  choices: { folder: string; title: string; depth: number }[],
  drafts: ContentItem[],
  ownId: string,
): { value: string; title: string; depth: number; draft: boolean }[] {
  const excluded = new Set([ownId, ...draftsUnder(drafts, ownId).map((d) => d.draftId!)]);
  const usable = drafts.filter((d) => d.draftId && !excluded.has(d.draftId));
  const usableIds = new Set(usable.map((d) => d.draftId!));
  const folders = new Set(choices.map((c) => c.folder));
  // The draft pages under each choice ("" for the top level).
  const below = new Map<string, ContentItem[]>();
  for (const d of usable) {
    const under = d.draftParent ?? "";
    const draft = parentDraftOf(under);
    const key = draft !== null ? (usableIds.has(draft) ? under : "") : folders.has(under) ? under : "";
    below.set(key, [...(below.get(key) ?? []), d]);
  }
  const out: { value: string; title: string; depth: number; draft: boolean }[] = [];
  const addDrafts = (key: string, depth: number) => {
    for (const d of (below.get(key) ?? []).sort((a, b) => a.title.localeCompare(b.title))) {
      const value = draftParentRef(d.draftId!);
      out.push({ value, title: d.title, depth, draft: true });
      addDrafts(value, depth + 1);
    }
  };
  for (const c of choices) {
    out.push({ value: c.folder, title: c.title, depth: c.depth, draft: false });
    addDrafts(c.folder, c.depth + 1);
  }
  addDrafts("", 0);
  return out;
}
