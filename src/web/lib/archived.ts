// SPDX-License-Identifier: MIT
// What can be done to an archived post or page, from its preview: republish
// it (back to its old address), republish it as a draft (when the page it was
// under is gone) or move it to the Bin.

import { api } from "./api";

/** Republishes an archived file; returns its published path. */
export async function republishArchived(item: { path: string; sha: string }): Promise<string> {
  const res = await api<{ path: string }>("/api/lifecycle", { method: "POST", body: { action: "republish", path: item.path, sha: item.sha } });
  return res.path;
}

/** Turns an archived file into a draft; returns the draft's type and ID, to open it in the editor. */
export async function redraftArchived(item: { path: string; sha: string }): Promise<{ type: "post" | "page"; draftId: string }> {
  return api<{ type: "post" | "page"; draftId: string }>("/api/lifecycle", { method: "POST", body: { action: "redraft", path: item.path, sha: item.sha } });
}

/** Moves an archived file to the Bin. */
export async function deleteArchived(item: { path: string; sha: string }): Promise<void> {
  await api("/api/bin/delete", { method: "POST", body: { path: item.path, sha: item.sha } });
}

/** The list's address (its filters) when a preview was opened from it, to go back to. */
let listSearch: string | null = null;

export function rememberListSearch(search: string): void {
  listSearch = search;
}

/** The list address to go back to from a preview: the one it was opened from, or the archived filter. */
export function takeListSearch(): string {
  const search = listSearch ?? "?state=archived";
  listSearch = null;
  return search;
}
