// SPDX-License-Identifier: MIT
//
// Pages under a parent page, recorded by folder only (no front matter field).
// Every path here is relative to `[site] pages_dir`.
//
// A page's own folder is where its subpages go:
//
//   event2026.md                 event2026     (a page next to its folder)
//   event2026/event2026.md       event2026     (the folder's own page)
//   event2026/schedule.md        event2026/schedule
//   event2026/venue/index.md     event2026/venue (a bundle: no subpages)
//
// Its parent (`{parent}` in `page_filename` and `page_url`) is the folder that
// one is in: "" for the top level, `event2026` for the last three above.

/** Whether a page file pattern places pages under their parent (`{parent}`). */
export const usesParent = (pattern: string | undefined): boolean => !!pattern?.includes("{parent}");

/** The page's own folder, from its path below `pages_dir`: where its subpages go (a bundle's: its folder). */
export function pageHome(rel: string): string {
  const parts = rel.split("/");
  const file = parts.pop()!;
  const name = file.replace(/\.md$/, "");
  const dir = parts.join("/");
  if (name === "index" || (parts.length && name === parts[parts.length - 1])) return dir;
  return dir ? `${dir}/${name}` : name;
}

/** The parent folder of a page (`{parent}`), "" at the top level. */
export function pageParent(rel: string): string {
  const own = pageHome(rel);
  const i = own.lastIndexOf("/");
  return i < 0 ? "" : own.slice(0, i);
}

/** The parent folder of a page by its repository path, "" if it isn't under `pagesDir`. */
export function pageParentOf(pagesDir: string, path: string): string {
  return path.startsWith(`${pagesDir}/`) ? pageParent(path.slice(pagesDir.length + 1)) : "";
}

/**
 * The folder a page's subpages go in, or null for a page bundle (`index.md`):
 * Hugo treats every other file in a bundle's folder as one of its resources,
 * not as a page.
 */
export function subpageFolder(rel: string): string | null {
  return rel === "index.md" || rel.endsWith("/index.md") ? null : pageHome(rel);
}

/** A parent folder as sent by a client or kept in a draft: relative, with no empty, `.` or `..` parts. */
export function validParent(value: string): boolean {
  if (value === "") return true;
  if (value.length > 256 || value.includes("\\") || [...value].some((ch) => ch < " ")) return false;
  return value.split("/").every((p) => p !== "" && p !== "." && p !== ".." && p.trim() === p);
}

/** A pattern with `{parent}` filled in: an empty parent leaves no doubled or leading `/`. */
export function fillParent(pattern: string, parent: string): string {
  const filled = pattern.replaceAll("{parent}", parent);
  return parent ? filled : filled.replace(/\/{2,}/g, "/");
}

/** A page's name: its file's, or its folder's for `x/x.md` and a bundle's `x/index.md`. */
export function pageName(rel: string): string {
  return pageHome(rel).split("/").pop()!;
}

/**
 * Where a page goes under `parent` (its folder, "" for the top level) with the
 * name `name`, in the shape it has: `name.md`, `name/name.md` or a bundle's
 * `name/index.md`.
 */
export function placedPage(rel: string, parent: string, name: string): string {
  const parts = rel.split("/");
  const file = parts.pop()!.replace(/\.md$/, "");
  const prefix = parent ? `${parent}/` : "";
  if (file === "index") return `${prefix}${name}/index.md`;
  if (parts.length && file === parts[parts.length - 1]) return `${prefix}${name}/${name}.md`;
  return `${prefix}${name}.md`;
}

/** Whether a folder is `folder` itself or one below it. */
export const within = (path: string, folder: string): boolean => path === folder || path.startsWith(`${folder}/`);
