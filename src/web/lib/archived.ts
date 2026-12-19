// SPDX-License-Identifier: MIT
// What can be done to an archived post or page, from the Pages or Posts list
// and from its preview alike: republish it (back to its old address) or move
// it to the Bin. The server makes the same checks for both.

import { api } from "./api";

/** Republishes an archived file; returns its published path. */
export async function republishArchived(item: { path: string; sha: string }): Promise<string> {
  const res = await api<{ path: string }>("/api/lifecycle", { method: "POST", body: { action: "republish", path: item.path, sha: item.sha } });
  return res.path;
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
