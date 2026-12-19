// SPDX-License-Identifier: MIT
//
// What the Publish sheet offers: pending changes to published posts and pages
// (checked), then drafts (checked only when marked ready); a draft page under
// another draft goes with that one.

import { parentDraftOf } from "../../shared/publish";
import type { ContentItem } from "./content-index";
import { draftsUnder } from "./page-tree";

export interface Publishable {
  key: string;
  kind: "change" | "draft";
  item: ContentItem;
  /** A draft page: the draft pages under it, published with it. */
  under: number;
  /** Checked when the sheet opens. */
  checked: boolean;
}

/** What can be published: pending changes, then drafts (a draft page under another draft goes with that one). */
export function publishables(items: ContentItem[]): Publishable[] {
  const drafts = items.filter((i) => i.state === "draft" && i.draftId && i.path.endsWith(`/${i.draftId}.md`));
  const ids = new Set(drafts.map((d) => d.draftId!));
  const changes = items
    .filter((i) => i.state === "pending" && i.draftId && i.draftOf)
    .map((item) => ({ key: `change:${item.draftId}`, kind: "change" as const, item, under: 0, checked: true }));
  const roots = drafts
    .filter((d) => {
      const parent = d.kind === "page" && d.draftParent ? parentDraftOf(d.draftParent) : null;
      return !parent || !ids.has(parent);
    })
    .map((item) => ({
      key: `draft:${item.draftId}`,
      kind: "draft" as const,
      item,
      under: item.kind === "page" ? draftsUnder(drafts, item.draftId!).length : 0,
      checked: !!item.draftReady,
    }));
  const byTitle = (a: Publishable, b: Publishable) => a.item.title.localeCompare(b.item.title);
  return [...changes.sort(byTitle), ...roots.sort(byTitle)];
}
