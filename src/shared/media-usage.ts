// SPDX-License-Identifier: MIT
//
// Which images and attached files in MEDIA the site's content uses. The app
// shows it in *Media*, and the Worker checks it before an image goes to the
// Bin (#547): both read the same content folders (GET /api/content's query)
// and decide the same way.

import { ATTACHMENT, FILE_EXTENSION_PATTERN } from "./file-types";

/** An entry of the content query's folder trees. */
export type ContentEntry = { name: string; type: string; object: { oid?: string; text?: string | null; isBinary?: boolean; entries?: ContentEntry[] } | null };

/** The Markdown files of a folder tree that have text, with paths relative to it. */
export function markdownFiles(entries: ContentEntry[] | undefined, prefix = ""): { rel: string; sha: string; text: string }[] {
  const out: { rel: string; sha: string; text: string }[] = [];
  for (const e of entries ?? []) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.object?.entries) out.push(...markdownFiles(e.object.entries, rel));
    else if (e.type === "blob" && e.name.endsWith(".md") && typeof e.object?.text === "string" && e.object.oid) {
      out.push({ rel, sha: e.object.oid, text: e.object.text });
    }
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The MEDIA keys a file refers to: anything after the content prefix or the
 * public URL that looks like an image or an attached file, wherever it is
 * (`![](…)`, `[…](…)`, `<a href>`, front matter, shortcodes).
 */
export function mediaKeysIn(text: string, media: { contentPrefix: string; publicUrl: string }): string[] {
  const starts = [...new Set([media.contentPrefix, media.publicUrl].filter(Boolean))].map(escape).join("|");
  if (!starts) return [];
  const keys = new Set<string>();
  for (const m of text.matchAll(new RegExp(`(?:${starts})([^\\s"'()<>\\]]+?\\.(?:jpe?g|png|webp|gif|avif|${FILE_EXTENSION_PATTERN}))(?![A-Za-z0-9])`, "gi"))) {
    let key = m[1]!;
    try {
      key = decodeURI(key);
    } catch {
      // Not valid percent-encoding: kept as written.
    }
    keys.add(key);
  }
  return [...keys];
}

const stemOf = (key: string) => key.replace(/\.[A-Za-z0-9]+$/, "");

/**
 * Whether an image or attached file is used, given the keys each file refers
 * to. A reference to one of an image's size variants counts; when unsure (a
 * name that ends in a number), it counts as used.
 */
export function mediaUsage(referenced: Iterable<string[]>): (key: string) => boolean {
  const stems = new Set<string>();
  /** Attached files have no variants: only the key itself. */
  const files = new Set<string>();
  for (const keys of referenced) {
    for (const key of keys) {
      if (ATTACHMENT.test(key)) {
        files.add(key);
        continue;
      }
      const stem = stemOf(key);
      stems.add(stem);
      stems.add(stem.replace(/-\d{2,5}$/, ""));
    }
  }
  return (key) => (ATTACHMENT.test(key) ? files.has(key) : stems.has(stemOf(key)));
}
