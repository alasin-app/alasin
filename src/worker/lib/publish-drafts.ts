// SPDX-License-Identifier: MIT
//
// Publishing drafts in one commit: one draft, or a draft page with the draft
// pages under it (`draftParent: draft:<draftId>`), nested ones included.
//
// A draft page may go under another draft page while neither is published;
// it names the parent by its draft ID because the parent's address can still
// change. So:
//
//   - a draft whose parent is still a draft isn't published alone;
//   - a parent published alone takes its subpage drafts along as drafts: they
//     get its folder in `draftParent`, in the same commit;
//   - a parent published with its tree publishes every draft under it, each
//     into the folder of the one above it.
//
// All draft pages are read in one request, the images of each draft are
// copied to MEDIA before the commit (retry-safe, see publish-media.ts), and
// the published files are sent inline: as many GitHub requests for a tree of
// twenty pages as for one.

import type { Context } from "hono";
import type { AlasinConfig } from "../../shared/config/schema";
import { parseFields, splitFrontMatter } from "../../shared/frontmatter";
import { isMenuHidden, type MenuPages } from "../../shared/page-menu";
import { pageHome, pageParentOf, subpageFolder, usesParent } from "../../shared/page-parent";
import {
  contentPath,
  DRAFT_PARENT,
  draftImageRefs,
  draftInfo,
  type DraftInfo,
  maintainedFields,
  parseDay,
  pendingOf,
  publishedText,
  withFields,
  type Day,
} from "../../shared/publish";
import { isUlid } from "../../shared/ulid";
import type { AppEnv } from "../app";
import { lockedBy } from "./lock-check";
import { menuAncestors, parentPageExists, withMenuEntry } from "./page-tree";
import { copyDraftImages, mediaSettings, MissingImageError } from "./publish-media";
import type { FileChange, Repo } from "./repo";

export type DraftType = "post" | "page";

/** The draft the writer publishes: its text (saved, or the editor's unsaved one) and its saved file's SHA (null: never saved). */
export interface RootDraft {
  type: DraftType;
  id: string;
  text: string;
  sha: string | null;
  /** The post's day in the author's time zone, for folders named by date. */
  day: Day;
}

export interface PublishedDraft {
  type: DraftType;
  id: string;
  title: string;
  /** Where it was published. */
  path: string;
}

export interface PublishPlan {
  changes: FileChange[];
  /** The root first, then the pages under it, parents before their subpages. */
  published: PublishedDraft[];
  /** Subpage drafts left as drafts, now under the root's folder. */
  moved: string[];
  message: string;
}

export interface DraftFile {
  id: string;
  type: DraftType;
  path: string;
  sha: string;
  text: string;
  info: DraftInfo;
  /** A pending change: the published file it changes and the version it was made from. */
  pending: { of: string; base: string } | null;
}

export function draftPath(config: AlasinConfig, type: DraftType, id: string): string {
  return `${config.drafts.dir}/${type}s/${id}.md`;
}

/** Every draft of a type (pending changes included), with its SHA, text and front matter: one request. */
export async function readDrafts(repo: Repo, config: AlasinConfig, type: DraftType): Promise<DraftFile[]> {
  const dir = `${config.drafts.dir}/${type}s`;
  const out: DraftFile[] = [];
  for (const f of await repo.readTree(dir, 0)) {
    const id = f.path.slice(dir.length + 1).replace(/\.md$/, "");
    if (!f.path.endsWith(".md") || !isUlid(id)) continue;
    // A large draft's text isn't in the tree answer: read it on its own (rare).
    const file = f.text !== null ? { content: f.text, sha: f.sha } : await repo.getFile(f.path);
    const info = file ? draftInfo(file.content) : null;
    if (file && info) out.push({ id, type, path: f.path, sha: file.sha, text: file.content, info, pending: pendingOf(file.content) });
  }
  return out;
}

/** Every draft page that is a new page (not a pending change): one request. */
export async function readDraftPages(repo: Repo, config: AlasinConfig): Promise<DraftFile[]> {
  return (await readDrafts(repo, config, "page")).filter((d) => !d.pending);
}

/** The draft pages under the draft `id`, nested ones included, parents before their subpages. */
export function draftsUnder(pages: DraftFile[], id: string): DraftFile[] {
  const out: DraftFile[] = [];
  const seen = new Set([id]);
  for (let i = -1; i < out.length; i++) {
    const parent = i < 0 ? id : out[i]!.id;
    for (const p of pages) {
      if (p.info.parentDraft !== parent || seen.has(p.id)) continue;
      seen.add(p.id);
      out.push(p);
    }
  }
  return out;
}

const fieldsOf = (text: string) => {
  const split = splitFrontMatter(text);
  return split ? parseFields(split.format, split.raw) : new Map<string, unknown>();
};

/** Whether a draft names its author: a GitHub login or a name. */
function hasAuthor(config: AlasinConfig, text: string): boolean {
  const fields = fieldsOf(text);
  return [config.site.author_id_field, config.site.author_field].some((f) => String(fields.get(f) ?? "").trim() !== "");
}

type Refusal = { status: 404 | 409 | 422; error: string; message: string };
const refuse = (status: Refusal["status"], error: string, message: string): Refusal => ({ status, error, message });

/**
 * The commit that publishes `root` (and, with `tree`, every draft page under
 * it), or why it can't be done. Copies the images of the drafts published to
 * MEDIA; nothing in the repository changes until the caller commits.
 */
export async function planPublish(c: Context<AppEnv>, repo: Repo, root: RootDraft, opts: PlanOptions): Promise<PublishPlan | Response> {
  const result = await plan(c, repo, root, opts);
  if (result instanceof Response || "changes" in result) return result;
  return c.json({ error: result.error, message: result.message }, result.status);
}

/** `pages`: the draft pages (readDraftPages), when the caller has read them already. */
export interface PlanOptions {
  tree: boolean;
  pages?: DraftFile[];
}

async function plan(c: Context<AppEnv>, repo: Repo, root: RootDraft, opts: PlanOptions): Promise<PublishPlan | Refusal | Response> {
  const config = c.get("config");
  const pagesDir = config.site.pages_dir;
  const info = draftInfo(root.text);
  if (!info) return refuse(422, "invalid", "The draft's front matter can't be read.");
  if (!info.title) return refuse(422, "no_title", "Give the draft a title before publishing.");
  if (pendingOf(root.text)) return refuse(422, "invalid", "These are changes to a published post or page: publish them from there.");
  const isPage = root.type === "page";

  // Draft pages: the root's parent, if a draft, and the drafts under the root.
  const pages = isPage ? (opts.pages ?? (await readDraftPages(repo, config))) : [];
  if (isPage && info.parentDraft) {
    return pages.some((p) => p.id === info.parentDraft)
      ? refuse(409, "parent_is_draft", "The page this goes under isn't published yet. Publish that page, with the pages under it.")
      : refuse(422, "no_parent", 'The page this draft goes under no longer exists. Choose another page for "Under".');
  }
  const parent = isPage ? info.parent : "";
  if (parent === null) return refuse(422, "invalid", "The page this draft goes under can't be read.");
  const under = isPage ? draftsUnder(pages, root.id) : [];
  const children = under.filter((p) => p.info.parentDraft === root.id);

  // What is published, each with the folder it goes into; parents first.
  type Item = { type: DraftType; id: string; text: string; sha: string | null; info: DraftInfo; day: Day; source: string; target?: string };
  const items: Item[] = [{ ...root, info, source: draftPath(config, root.type, root.id) }];
  if (opts.tree) {
    for (const p of under) {
      items.push({ type: "page", id: p.id, text: p.text, sha: p.sha, info: p.info, day: parseDay(p.info.date) ?? root.day, source: p.path });
    }
  }
  const byId = new Map(items.map((i) => [i.id, i]));
  const targets = new Set<string>();
  for (const item of items) {
    if (!item.info.title) return refuse(422, "no_title", `Give the draft "${item.info.slug || item.id}" under this page a title before publishing.`);
    // Every post and page has an author (the editor checks the one open).
    if (item !== items[0] && !hasAuthor(config, item.text)) return refuse(422, "no_author", `Choose an author for "${item.info.title}" before publishing.`);
    let folder = parent;
    if (item !== items[0]) {
      const above = byId.get(item.info.parentDraft!)!;
      const sub = subpageFolder(above.target!.slice(pagesDir.length + 1));
      if (sub === null) return refuse(422, "no_subpages", `"${above.info.title}" is a page bundle, which can't have pages under it.`);
      folder = sub;
    }
    if (folder && folder.split("/").pop() === item.info.slug) {
      return refuse(409, "exists", `"${item.info.title}" can't have the same address as the page it's under. Change its slug and try again.`);
    }
    item.target = contentPath(config, item.type, item.info.slug, item.day, folder);
    if (targets.has(item.target)) return refuse(409, "exists", `Two of these pages would go to ${item.target}. Change the slug of one of them.`);
    targets.add(item.target);
  }

  // The subpage drafts left behind go under the root's folder.
  const leftBehind = opts.tree ? [] : children;
  const rootFolder = isPage ? subpageFolder(items[0]!.target!.slice(pagesDir.length + 1)) : null;
  if (leftBehind.length && rootFolder === null) return refuse(422, "no_subpages", "This page is a page bundle, which can't have pages under it.");

  // Not while someone else has one of them open.
  for (const p of [...items.slice(1), ...leftBehind]) {
    const locked = await lockedBy(c, `draft:${p.id}`, undefined, "a draft under this page");
    if (locked) return locked;
  }
  // Not into a folder without its page (deleted or moved since the draft chose it).
  if (parent && usesParent(config.site.page_filename) && !(await parentPageExists(repo, pagesDir, parent))) {
    return refuse(422, "no_parent", 'The page this draft goes under no longer exists. Choose another page for "Under".');
  }

  // Images, draft by draft (each copy is retry-safe).
  const urls = new Map<string, Map<string, string>>();
  for (const item of items) {
    try {
      urls.set(item.id, await copyDraftImages(c.var.drafts, c.var.media, draftImageRefs(item.text), item.day, mediaSettings(config)));
    } catch (err) {
      if (err instanceof MissingImageError) {
        return refuse(422, "missing_image", `An image or file in the text (${err.file}) no longer exists. Remove it and try again.`);
      }
      throw err;
    }
  }

  // Menu entries (`[site] page_menu`): the pages above the root, then each published page as it's placed.
  const menu: MenuPages = new Map();
  if (isPage && config.site.page_menu) {
    for (const [k, v] of await menuAncestors(repo, config, items[0]!.target!.slice(pagesDir.length + 1))) menu.set(k, v);
  }

  const changes: FileChange[] = [];
  for (const item of items) {
    const target = item.target!;
    let content = publishedText(
      item.text,
      urls.get(item.id)!,
      maintainedFields(config, item.type, item.info, item.day, { url: true, parent: pageParentOf(pagesDir, target) }),
    );
    if (item.type === "page" && config.site.page_menu) {
      const rel = target.slice(pagesDir.length + 1);
      content = withMenuEntry(config, rel, content, menu);
      menu.set(pageHome(rel), isMenuHidden(fieldsOf(content)));
    }
    changes.push({ path: target, content, expectedSha: null, inline: true });
    if (item.sha) changes.push({ path: item.source, content: null, expectedSha: item.sha });
  }
  for (const p of leftBehind) {
    changes.push({ path: p.path, content: withFields(p.text, [[DRAFT_PARENT, rootFolder]]), expectedSha: p.sha, inline: true });
  }

  const kind = root.type === "post" ? "post" : "page";
  const title = info.title.replace(/\s+/g, " ");
  const more = items.length - 1;
  // With more than one page added, trailers say where each draft went (see the drafts' /fate).
  const trailers = more ? `\n\n${items.map((i) => `Alasin-Published: ${i.id} ${i.target}`).join("\n")}` : "";
  return {
    changes,
    published: items.map((i) => ({ type: i.type, id: i.id, title: i.info.title, path: i.target! })),
    moved: leftBehind.map((p) => p.id),
    message: `${more ? `Publish page tree: ${title} (+${more} ${more === 1 ? "page" : "pages"})` : `Publish ${kind}: ${title}`}${trailers}`,
  };
}

/** Where a commit's trailers say the draft `id` was published, if they do. */
export function publishedPathIn(message: string, id: string): string | null {
  const m = new RegExp(`^Alasin-Published: ${id} (\\S+)$`, "m").exec(message);
  return m ? m[1]! : null;
}
