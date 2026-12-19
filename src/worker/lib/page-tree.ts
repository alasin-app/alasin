// SPDX-License-Identifier: MIT
//
// Moving a page together with what is under it, in a site that keeps pages
// under their parent page (`{parent}` in `[site] page_filename`). The folder
// named after the page (its subpages) or, for a page bundle, the bundle's own
// folder moves with it, in the caller's commit:
//
//   - every other file keeps its bytes (moved by blob, never read), so a
//     bundle's PDFs and images move unchanged;
//   - a page whose `url` follows `[site] page_url` gets its new address, and
//     keeps the old one in `aliases`; a `url` written by hand stays;
//   - drafts that are to go under a folder that moves (`draftParent`) follow it.
//
// Refused while someone else has one of the moved pages or drafts open.

import type { Context } from "hono";
import type { AlasinConfig } from "../../shared/config/schema";
import { parseFields, splitFrontMatter } from "../../shared/frontmatter";
import { ancestorFolders, isMenuHidden, menuChanges, type MenuPages } from "../../shared/page-menu";
import { pageHome, pageName, pageParentOf, subpageFolder, usesParent, within } from "../../shared/page-parent";
import { aliasesAfter, contentUrl, DRAFT_PARENT, draftInfo, parseDay, withFields } from "../../shared/publish";
import type { AppEnv } from "../app";
import { lockedBy } from "./lock-check";
import type { FileChange, Repo } from "./repo";
import { refuseWithPending } from "./pending";

const dirname = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

/** The folder that moves with a page: its subpages' folder, or a bundle's own. */
function folderOf(pagesDir: string, path: string): string {
  const rel = path.slice(pagesDir.length + 1);
  const sub = subpageFolder(rel);
  return sub === null ? dirname(path) : `${pagesDir}/${sub}`;
}

/** The pages below a page (not a bundle's resources): what would be left without a parent. */
export async function subpagesOf(repo: Repo, pagesDir: string, path: string): Promise<{ path: string }[]> {
  const sub = subpageFolder(path.slice(pagesDir.length + 1));
  if (sub === null) return [];
  const files = (await repo.readTree(`${pagesDir}/${sub}`)).filter((f) => f.path !== path);
  return files.filter((f) => isPage(f.path, files));
}

/** Whether a file below a moved folder is a page: Markdown, not `_index.md`, and not a resource of a bundle there. */
function isPage(path: string, files: { path: string }[]): boolean {
  if (!path.endsWith(".md") || path.endsWith("/_index.md")) return false;
  if (path.endsWith("/index.md")) return true;
  return !files.some((f) => f.path.endsWith("/index.md") && within(dirname(path), dirname(f.path)));
}

/**
 * A page's text with its `url` moved from where `oldPath` puts it to where
 * `newPath` does, if it follows `[site] page_url` (by its slug or its file
 * name); unchanged otherwise.
 */
export function followedUrl(config: AlasinConfig, text: string, oldPath: string, newPath: string): string {
  const pattern = config.site.page_url;
  const split = splitFrontMatter(text);
  if (!pattern || !split) return text;
  const fields = parseFields(split.format, split.raw);
  const url = fields.get("url");
  const info = draftInfo(text);
  if (typeof url !== "string" || !info) return text;
  const pagesDir = config.site.pages_dir;
  const day = parseDay(info.date) ?? parseDay(new Date().toISOString())!;
  const [oldParent, newParent] = [pageParentOf(pagesDir, oldPath), pageParentOf(pagesDir, newPath)];
  for (const slug of new Set([info.slug, pageName(oldPath.slice(pagesDir.length + 1))])) {
    if (!slug || contentUrl(pattern, slug, day, oldParent) !== url) continue;
    const next = contentUrl(pattern, slug, day, newParent);
    return next === url ? text : withFields(text, [["url", next], ["aliases", aliasesAfter(fields.get("aliases"), url, next)]]);
  }
  return text;
}

/**
 * The changes that move everything under the page at `from` to where the page
 * at `to` keeps it, not including the page file itself (the caller's). An
 * answer to send instead if it can't be done.
 */
export async function pageTreeChanges(c: Context<AppEnv>, repo: Repo, from: string, to: string, mainText = ""): Promise<FileChange[] | Response> {
  const config = c.get("config");
  const pagesDir = config.site.pages_dir;
  const [oldDir, newDir] = [folderOf(pagesDir, from), folderOf(pagesDir, to)];
  if (oldDir === newDir) return [];
  const changes: FileChange[] = [];

  // One request for the folder, with every file's SHA and text (Workers allow a request few subrequests).
  const files = (await repo.readTree(oldDir)).filter((f) => f.path !== from);
  if (files.length && (await repo.listDir(newDir)).length) {
    return c.json({ error: "exists", message: `Something already exists at ${newDir}. Choose another address.` }, 409);
  }
  // Menu entries (`[site] page_menu`): the pages above the new place, the page itself and the pages moving with it.
  const menuPages: MenuPages = new Map();
  if (config.site.page_menu && files.length) {
    for (const [k, v] of await menuAncestors(repo, config, to.slice(pagesDir.length + 1))) menuPages.set(k, v);
    menuPages.set(pageHome(to.slice(pagesDir.length + 1)), isMenuHidden(fieldsOf(mainText)));
    for (const f of files) {
      if (isPage(f.path, files) && f.text !== null) {
        menuPages.set(pageHome(`${newDir}${f.path.slice(oldDir.length)}`.slice(pagesDir.length + 1)), isMenuHidden(fieldsOf(f.text)));
      }
    }
  }
  // Not while a page that moves has changes not published yet.
  const pending = await refuseWithPending(c, repo, files.filter((f) => isPage(f.path, files)).map((f) => f.path), "A page under this one");
  if (pending) return pending;
  for (const f of files) {
    const target = `${newDir}${f.path.slice(oldDir.length)}`;
    if (!isPage(f.path, files)) {
      changes.push({ path: target, content: null, blob: f.sha, expectedSha: null }, { path: f.path, content: null, expectedSha: f.sha });
      continue;
    }
    const locked = await lockedBy(c, `file:${f.path}`, undefined, "a page under this one");
    if (locked) return locked;
    const file = f.text === null ? await repo.getFile(f.path) : { content: f.text, sha: f.sha };
    if (!file) return c.json({ error: "conflict", message: "Something changed meanwhile. Reload and try again." }, 409);
    changes.push(
      {
        path: target,
        content: withMenuEntry(config, target.slice(pagesDir.length + 1), followedUrl(config, file.content, f.path, target), menuPages),
        expectedSha: null,
        inline: true,
      },
      { path: f.path, content: null, expectedSha: file.sha },
    );
  }

  // Drafts to go under a page that moves: a bundle has no subpages.
  const [oldFolder, newFolder] = [subpageFolder(from.slice(pagesDir.length + 1)), subpageFolder(to.slice(pagesDir.length + 1))];
  if (oldFolder !== null && newFolder !== null) {
    const dir = `${config.drafts.dir}/pages`;
    for (const d of await repo.readTree(dir, 0)) {
      const id = d.path.slice(dir.length + 1).replace(/\.md$/, "");
      const parent = /^[0-9A-Z]{26}$/.test(id) && d.text !== null ? draftInfo(d.text)?.parent : null;
      if (!parent || !within(parent, oldFolder)) continue;
      const locked = await lockedBy(c, `draft:${id}`, undefined, "a draft to go under this page");
      if (locked) return locked;
      changes.push({ path: d.path, content: withFields(d.text!, [[DRAFT_PARENT, `${newFolder}${parent.slice(oldFolder.length)}`]]), expectedSha: d.sha, inline: true });
    }
  }
  return changes;
}

/**
 * A 409 answer if a published page has pages under it, in a site that keeps
 * pages under their parent: unpublishing, archiving or deleting it would leave
 * them in a folder without its page. Null if it can go ahead.
 */
export async function refuseWithSubpages(c: Context<AppEnv>, repo: Repo, path: string): Promise<Response | null> {
  const { site } = c.get("config");
  if (!usesParent(site.page_filename) || !path.startsWith(`${site.pages_dir}/`)) return null;
  const below = await subpagesOf(repo, site.pages_dir, path);
  if (!below.length) return null;
  const n = below.length;
  return c.json({ error: "has_subpages", message: `${n} ${n === 1 ? "page is" : "pages are"} under this page. Move or delete ${n === 1 ? "it" : "them"} first.` }, 409);
}

/** Whether a page whose folder is `parent` exists: `parent.md` or `parent/<name>.md` (a bundle's folder holds its resources, not pages). */
export async function parentPageExists(repo: Repo, pagesDir: string, parent: string): Promise<boolean> {
  if (!parent) return true;
  const last = parent.split("/").pop()!;
  const found = await Promise.all([`${pagesDir}/${parent}.md`, `${pagesDir}/${parent}/${last}.md`].map((p) => repo.getFile(p)));
  return found.some(Boolean);
}

/**
 * The pages above the page at `rel` (below `pages_dir`), for its menu entry:
 * each one's folder and whether it is left out. One request.
 */
export async function menuAncestors(repo: Repo, config: AlasinConfig, rel: string): Promise<MenuPages> {
  const pagesDir = config.site.pages_dir;
  const candidates = ancestorFolders(rel).flatMap((f) => [
    [f, `${pagesDir}/${f}.md`],
    [f, `${pagesDir}/${f}/${f.split("/").pop()}.md`],
  ]);
  const files = await repo.readFiles(candidates.map(([, p]) => p!));
  const pages: MenuPages = new Map();
  for (const [folder, path] of candidates) {
    const file = files.get(path!);
    if (file && !pages.has(folder!)) pages.set(folder!, isMenuHidden(fieldsOf(file.text)));
  }
  return pages;
}

const fieldsOf = (text: string) => {
  const split = splitFrontMatter(text);
  return split ? parseFields(split.format, split.raw) : new Map<string, unknown>();
};

/** A page's text with its menu entry as it should be at `rel`, given the pages above it. */
export function withMenuEntry(config: AlasinConfig, rel: string, text: string, pages: MenuPages): string {
  if (!config.site.page_menu || !splitFrontMatter(text)) return text;
  const changes = menuChanges(config, rel, fieldsOf(text), pages);
  return changes.length ? withFields(text, changes) : text;
}

/**
 * The changes that keep the menu entries of the pages under a page (at
 * `path`, now with `text`) as they should be: a page left out takes the pages
 * under it out too, and puts them back when it returns. Only the files that
 * change; [] if `[site] page_menu` is off or nothing is under it.
 */
export async function menuSubtreeChanges(repo: Repo, config: AlasinConfig, path: string, text: string, above: MenuPages): Promise<FileChange[]> {
  const pagesDir = config.site.pages_dir;
  const rel = path.slice(pagesDir.length + 1);
  const sub = subpageFolder(rel);
  if (!config.site.page_menu || sub === null) return [];
  const all = await repo.readTree(`${pagesDir}/${sub}`);
  const files = all.filter((f) => f.path !== path && isPage(f.path, all) && f.text !== null);
  if (!files.length) return [];
  const pages: MenuPages = new Map([...above, [pageHome(rel), isMenuHidden(fieldsOf(text))]]);
  for (const f of files) pages.set(pageHome(f.path.slice(pagesDir.length + 1)), isMenuHidden(fieldsOf(f.text!)));
  const changes: FileChange[] = [];
  for (const f of files) {
    const next = withMenuEntry(config, f.path.slice(pagesDir.length + 1), f.text!, pages);
    if (next !== f.text) changes.push({ path: f.path, content: next, expectedSha: f.sha, inline: true });
  }
  return changes;
}
