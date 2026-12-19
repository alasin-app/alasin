// SPDX-License-Identifier: MIT
//
// The commit that replaces a published post or page with an edited version,
// shared by saving it directly (PUT /api/content/file) and by publishing a
// pending change (POST /api/publish):
//
//   - draft images the text uses (photos added while editing) are copied to
//     MEDIA first, never overwriting (retry-safe);
//   - `lastmod` is set; with a new address or date the file moves to the name
//     the content layout gives, its `url` follows and the old one goes to
//     `aliases`; a page takes what is under it along (page-tree.ts);
//   - a page's menu entry, and those of the pages under it, are kept.
//
// The published file must still be at `sha`. Nothing is committed here.

import type { Context } from "hono";
import { parseFields, splitFrontMatter } from "../../shared/frontmatter";
import { pageName, pageParentOf, placedPage, usesParent } from "../../shared/page-parent";
import { aliasesAfter, contentPath, draftImageRefs, draftInfo, maintainedFields, parseDay, replaceImageUrls, withFields } from "../../shared/publish";
import type { AppEnv } from "../app";
import { publishedKind } from "./content-paths";
import { menuAncestors, menuSubtreeChanges, pageTreeChanges, withMenuEntry } from "./page-tree";
import { copyDraftImages, mediaSettings, MissingImageError } from "./publish-media";
import type { FileChange, Repo } from "./repo";

export interface UpdatePlan {
  kind: "post" | "page";
  /** Where the file ends up (its path, or a new one when its address or date changed). */
  target: string;
  /** The file's text as committed. */
  text: string;
  /** The file itself first, then what moves with it or changes its menu entry. */
  changes: FileChange[];
  message: string;
}

export async function planUpdate(
  c: Context<AppEnv>,
  repo: Repo,
  input: { path: string; sha: string; content: string; day?: string; updateUrl: boolean },
): Promise<UpdatePlan | Response> {
  const config = c.get("config");
  const { path, sha, content, updateUrl } = input;
  const kind = publishedKind(config, path);
  if (!kind) return c.json({ error: "not_found", message: "No such post or page." }, 404);
  const info = draftInfo(content);
  if (!info) return c.json({ error: "invalid", message: "The front matter can't be read." }, 422);
  const day = parseDay(input.day) ?? parseDay(info.date) ?? parseDay(new Date().toISOString())!;

  let urls: Map<string, string>;
  try {
    urls = await copyDraftImages(c.var.drafts, c.var.media, draftImageRefs(content), day, mediaSettings(config));
  } catch (err) {
    if (err instanceof MissingImageError) {
      return c.json({ error: "missing_image", message: `An image or file in the text (${err.file}) no longer exists. Remove it and try again.` }, 422);
    }
    throw err;
  }
  // A new address or date: the file follows (not page bundles, whose folder holds other files).
  // A page stays under its parent (`{parent}`), and what is under it moves with it.
  const parents = kind === "page" && usesParent(config.site.page_filename);
  const parent = parents ? pageParentOf(config.site.pages_dir, path) : "";
  const rel = path.slice(config.site.pages_dir.length + 1);
  // A page without a `slug` field keeps its file's name (not one made from its title): changing
  // only its date mustn't rename it and move what is under it.
  const split = parents ? splitFrontMatter(content) : null;
  const fields = split ? parseFields(split.format, split.raw) : null;
  const slug = fields && !String(fields.get("slug") ?? "").trim() ? pageName(rel) : info.slug;
  if (updateUrl && parent && parent.split("/").pop() === slug) {
    return c.json({ error: "exists", message: "A page can't have the same address as the page it's under. Choose another address." }, 409);
  }
  const moves = updateUrl && slug && !path.endsWith("/index.md");
  const target = !moves
    ? path
    : parents && /(^|\/)([^/]+)\/\2\.md$/.test(rel)
      ? `${config.site.pages_dir}/${placedPage(rel, parent, slug)}` // event2026/event2026.md: the folder is renamed too
      : contentPath(config, kind, slug, day, parent);
  const maintained = maintainedFields(config, kind, { slug }, day, { url: updateUrl, parent: parents ? pageParentOf(config.site.pages_dir, target) : "" });
  // A page that moves (with what is under it) keeps its old address as an alias, as they do.
  const oldUrl = fields?.get("url");
  const newUrl = maintained.find(([k]) => k === "url")?.[1];
  if (target !== path && typeof oldUrl === "string" && typeof newUrl === "string" && oldUrl !== newUrl) {
    maintained.push(["aliases", aliasesAfter(fields!.get("aliases"), oldUrl, newUrl)]);
  }
  let text = withFields(replaceImageUrls(content, urls), maintained);
  // Its menu entry (`[site] page_menu`), and those of the pages under it, which follow it in and out of the menu.
  let below: FileChange[] = [];
  if (parents && config.site.page_menu) {
    const above = await menuAncestors(repo, config, target.slice(config.site.pages_dir.length + 1));
    text = withMenuEntry(config, target.slice(config.site.pages_dir.length + 1), text, above);
    if (target === path) below = await menuSubtreeChanges(repo, config, path, text, above);
  }
  const moved = parents && target !== path ? await pageTreeChanges(c, repo, path, target, text) : [];
  if (moved instanceof Response) return moved;
  const title = (info.title || path).replace(/\s+/g, " ");
  const changes: FileChange[] =
    target === path
      ? [{ path, content: text, expectedSha: sha }, ...moved, ...below]
      : [{ path: target, content: text, expectedSha: null }, { path, content: null, expectedSha: sha }, ...moved, ...below];
  return { kind, target, text, changes, message: `Update ${kind}: ${title}` };
}
