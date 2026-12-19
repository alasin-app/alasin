// SPDX-License-Identifier: MIT
//
// The text side of publishing a draft: which draft images it uses, where the
// file and its images go, and the published file text. The Worker's publish
// route does the copying and the commit.

import type { AlasinConfig } from "./config/schema";
import { FILE_EXTENSION_PATTERN } from "./file-types";
import { joinFile, parseFields, setFields, slugify, splitFrontMatter, utcIso } from "./frontmatter";
import { fillParent, validParent } from "./page-parent";

/** A draft image or attached file as written in Markdown: `/api/draft-media/<draftId>/<file>`. */
const DRAFT_IMAGE = new RegExp(`/api/draft-media/([0-9A-HJKMNP-TV-Z]{26})/([a-z0-9][a-z0-9_-]{0,79}\\.(?:jpg|png|webp|gif|${FILE_EXTENSION_PATTERN}))`, "g");

export interface DraftImageRef {
  draftId: string;
  file: string;
}

/** The draft images and attached files a text refers to, each once, in order of first use. */
export function draftImageRefs(text: string): DraftImageRef[] {
  const seen = new Map<string, DraftImageRef>();
  for (const m of text.matchAll(DRAFT_IMAGE)) {
    const key = `${m[1]}/${m[2]}`;
    if (!seen.has(key)) seen.set(key, { draftId: m[1]!, file: m[2]! });
  }
  return [...seen.values()];
}

export interface Day {
  yyyy: string;
  mm: string;
  dd: string;
}

/** `YYYY-MM-DD` as its parts, or null if it isn't a valid date. */
export function parseDay(value: string | undefined): Day | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  if (!m) return null;
  // Round trip, so 2026-02-31 doesn't pass as 3 March.
  const d = new Date(`${m[0]}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[0]) return null;
  return { yyyy: m[1]!, mm: m[2]!, dd: m[3]! };
}

/** The R2 key of a published image, from `[media] path_pattern`. */
export function mediaKey(pattern: string, day: Day, name: string, ext: string): string {
  return pattern.replaceAll("{yyyy}", day.yyyy).replaceAll("{mm}", day.mm).replaceAll("{dd}", day.dd).replaceAll("{name}", name).replaceAll("{ext}", ext);
}

/**
 * Where a published post or page goes, from the content layout in `[site]`.
 * `parent` is a page's parent folder below `pages_dir` (`{parent}`), "" at the top level.
 */
export function contentPath(config: AlasinConfig, type: "post" | "page", slug: string, day: Day, parent = ""): string {
  const { site } = config;
  const pattern = type === "post" ? site.post_filename : site.page_filename;
  const file = fillParent(pattern, parent).replaceAll("{slug}", slug).replaceAll("{yyyy}", day.yyyy).replaceAll("{mm}", day.mm).replaceAll("{dd}", day.dd);
  return `${type === "post" ? site.posts_dir : site.pages_dir}/${file.replace(/^\/+/, "")}`;
}

/**
 * The draft-only front matter key holding the parent a new page goes under,
 * removed on publishing: a published page's folder (`event2026`), or another
 * draft page, by its draft ID (`draft:<draftId>`), while that one isn't
 * published yet.
 */
export const DRAFT_PARENT = "draftParent";

/** `draftParent` naming a draft page as the parent. */
export const draftParentRef = (draftId: string): string => `draft:${draftId}`;

/** The draft ID a `draftParent` value names (`draft:<draftId>`), or null if it names a folder. */
export function parentDraftOf(value: string): string | null {
  const m = /^draft:([0-9A-HJKMNP-TV-Z]{26})$/.exec(value);
  return m ? m[1]! : null;
}

export interface DraftInfo {
  title: string;
  date: string;
  /** The slug for the file name: the draft's own, or one made from the title. */
  slug: string;
  /** The parent folder a draft page goes under (`draftParent`), "" if none or a draft; null if it isn't a valid folder. */
  parent: string | null;
  /** The draft page it goes under (`draftParent: draft:<draftId>`), or null. */
  parentDraft: string | null;
}

/** Title, date and slug of a draft file, or null if it has no front matter. */
export function draftInfo(text: string): DraftInfo | null {
  const split = splitFrontMatter(text);
  if (!split) return null;
  const fields = parseFields(split.format, split.raw);
  const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
  const title = str(fields.get("title")).trim();
  const own = slugify(str(fields.get("slug")));
  const raw = str(fields.get(DRAFT_PARENT)).trim();
  const parentDraft = parentDraftOf(raw);
  // `draft:` that isn't a draft ID is no folder either.
  const parent = parentDraft ? "" : raw.startsWith("draft:") ? null : raw.replace(/^\/+|\/+$/g, "");
  return {
    title,
    date: str(fields.get("date")),
    slug: own !== "untitled" ? own : title ? slugify(title) : "",
    parent: parent !== null && validParent(parent) ? parent : null,
    parentDraft,
  };
}

/** A `url` field value from `[site] post_url` / `page_url`; `parent` as in `contentPath`. */
export function contentUrl(pattern: string, slug: string, day: Day, parent = ""): string {
  return fillParent(pattern, parent)
    .replaceAll("{slug}", slug).replaceAll("{yyyy}", day.yyyy).replaceAll("{mm}", day.mm).replaceAll("{dd}", day.dd);
}

/** Draft image and file URLs replaced by their public ones, anywhere in the file. */
export function replaceImageUrls(text: string, urls: Map<string, string>): string {
  return text.replace(DRAFT_IMAGE, (whole, id: string, file: string) => urls.get(`${id}/${file}`) ?? whole);
}

/** Changes front matter fields of a whole file line by line (see setFields). */
export function withFields(text: string, changes: [string, unknown][]): string {
  const split = splitFrontMatter(text);
  if (!split) throw new Error("file without front matter");
  return joinFile(split.format, setFields(split.format, split.raw, changes), split.body);
}

/**
 * The `aliases` field after an address changes from `oldAddress` to
 * `newAddress`: the old address added (once), the new one no longer an alias.
 */
export function aliasesAfter(had: unknown, oldAddress: string, newAddress: string): string[] {
  const aliases = (Array.isArray(had) ? had.map(String) : []).filter((a) => a !== newAddress);
  return aliases.includes(oldAddress) ? aliases : [...aliases, oldAddress];
}

/** What publishing and saving keep up to date: `lastmod` and, with a pattern, `url`. */
export function maintainedFields(
  config: AlasinConfig,
  type: "post" | "page",
  info: { slug: string },
  day: Day,
  opts: { url: boolean; now?: Date; parent?: string },
): [string, unknown][] {
  const out: [string, unknown][] = [];
  if (config.site.lastmod_field) out.push([config.site.lastmod_field, utcIso(opts.now ?? new Date())]);
  const pattern = type === "post" ? config.site.post_url : config.site.page_url;
  if (opts.url && pattern && info.slug) out.push(["url", contentUrl(pattern, info.slug, day, opts.parent)]);
  return out;
}

/**
 * The published file: draft image URLs replaced by their public ones, no
 * `draft` key (Hugo's default is published), no `draftId` or `draftParent`, plus `extra`
 * fields. Everything else in the front matter stays exactly as written.
 */
export function publishedText(text: string, urls: Map<string, string>, extra: [string, unknown][] = []): string {
  return withFields(replaceImageUrls(text, urls), [["draft", undefined], ["draftId", undefined], [DRAFT_PARENT, undefined], ...extra]);
}
