// SPDX-License-Identifier: MIT
// Which repository paths are posts and pages Alasin edits, and which are
// archived ones (`[archive] dir`, keeping their path under it).

import type { AlasinConfig } from "../../shared/config/schema";

/** A Markdown file by a plain relative path: no absolute, empty, `.` or `..` parts. */
const safe = (path: string) => path.endsWith(".md") && !path.startsWith("/") && !path.split("/").some((s) => s === ".." || s === "." || s === "");

/** The kind of a published post or page path, or null if it isn't one Alasin edits. */
export function publishedKind(config: AlasinConfig, path: string): "post" | "page" | null {
  if (!safe(path)) return null;
  if (path.startsWith(`${config.site.posts_dir}/`)) return "post";
  if (path.startsWith(`${config.site.pages_dir}/`)) return "page";
  return null;
}

/** The published path an archived path came from, or null if it isn't an archived post or page. */
export function archivedOrigin(config: AlasinConfig, path: string): string | null {
  if (!safe(path) || !path.startsWith(`${config.archive.dir}/`)) return null;
  const origin = path.slice(config.archive.dir.length + 1);
  return publishedKind(config, origin) ? origin : null;
}
