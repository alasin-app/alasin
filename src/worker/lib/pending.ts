// SPDX-License-Identifier: MIT
//
// Pending changes: edits of published posts and pages saved as drafts (with
// `draftOf` and `draftBase`, see shared/publish.ts) until they're published.
// While a file has one, what would change its path or take it off the site
// (unpublish, archive, delete, move) is refused: the change would be left
// pointing at nothing.

import type { Context } from "hono";
import type { AlasinConfig } from "../../shared/config/schema";
import type { AppEnv } from "../app";
import { publishedKind } from "./content-paths";
import { type DraftFile, readDrafts } from "./publish-drafts";
import type { Repo } from "./repo";

export type PendingChange = DraftFile & { pending: { of: string; base: string } };

/** The pending changes of one type: one request. */
export async function readPending(repo: Repo, config: AlasinConfig, type: "post" | "page"): Promise<PendingChange[]> {
  return (await readDrafts(repo, config, type)).filter((d): d is PendingChange => d.pending !== null);
}

/** The pending change of a published file, if it has one. */
export async function pendingFor(repo: Repo, config: AlasinConfig, path: string): Promise<PendingChange | null> {
  const kind = publishedKind(config, path);
  if (!kind) return null;
  return (await readPending(repo, config, kind)).find((p) => p.pending.of === path) ?? null;
}

/** A 409 answer if one of `paths` (published files of one type) has a pending change; null if none does. */
export async function refuseWithPending(c: Context<AppEnv>, repo: Repo, paths: string[], what = "This"): Promise<Response | null> {
  const config = c.get("config");
  const kind = paths.length ? publishedKind(config, paths[0]!) : null;
  if (!kind) return null;
  const wanted = new Set(paths);
  const found = (await readPending(repo, config, kind)).find((p) => wanted.has(p.pending.of));
  if (!found) return null;
  const title = found.info.title ? `"${found.info.title}"` : what;
  return c.json({ error: "has_pending", message: `${title} has changes that aren't published yet. Publish or discard them first.` }, 409);
}
