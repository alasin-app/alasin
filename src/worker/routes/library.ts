// SPDX-License-Identifier: MIT
//
// Browsing the public MEDIA bucket (read only), a level at a time so a large
// library is never listed at once. Media is only added from a post or page;
// here it can be found and reused (and orphaned images moved to the Bin, see
// media-bin.ts).
//
//   GET /api/media/folders?prefix=   sub-folders of a folder (e.g. "" → years, "2026/" → months)
//   GET /api/media/files?prefix=&cursor=   images in a folder, up to 1000 per page
//   GET /api/media/year?prefix=2026/   a year's images by month (keys only, variants grouped),
//                                      so every month can show its count before it's opened
//   GET /api/media/attachments?cursor=   attached files (PDFs) under `[files] path_pattern`'s
//                                      folder, up to 1000 keys listed per page, kept apart from images
//
// Image prefixes are limited to `[media] browse_prefixes`, files to their own folder.

import { Hono } from "hono";
import type { AlasinConfig } from "../../shared/config/schema";
import { ATTACHMENT, filesRoot } from "../../shared/file-types";
import { groupImages, type LibraryImage } from "../../shared/media-library";
import type { AppEnv } from "../app";

export const IMAGE = /\.(jpe?g|png|webp|gif|avif)$/i;

export const safe = (prefix: string) => prefix.length <= 512 && !prefix.includes("..") && !prefix.startsWith("/") && /^[A-Za-z0-9._/-]*$/.test(prefix);

/** Inside one of the browse prefixes. */
export const inside = (config: AlasinConfig, key: string) => config.media.browse_prefixes.some((p) => key.startsWith(p));

/** On the way to one of them (or inside one): folders that may be listed. */
const towards = (config: AlasinConfig, prefix: string) => inside(config, prefix) || config.media.browse_prefixes.some((p) => p.startsWith(prefix));

/** A published attached file Media may list and move to the Bin: under the files folder. */
export const attachmentKey = (config: AlasinConfig, key: string) => safe(key) && ATTACHMENT.test(key) && key.startsWith(filesRoot(config.files.path_pattern));

export const library = new Hono<AppEnv>();

library.get("/folders", async (c) => {
  const prefix = c.req.query("prefix") ?? "";
  const config = c.get("config");
  if (!safe(prefix) || !towards(config, prefix)) return c.json({ error: "invalid", message: "Not a media folder." }, 400);
  const folders: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await c.var.media.list({ prefix, delimiter: "/", limit: 1000, ...(cursor ? { cursor } : {}) });
    folders.push(...page.delimitedPrefixes.filter((f) => towards(config, f)));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor && folders.length < 5000);
  return c.json({ prefix, folders });
});

library.get("/files", async (c) => {
  const prefix = c.req.query("prefix") ?? "";
  const cursor = c.req.query("cursor") || undefined;
  if (!prefix || !safe(prefix) || !inside(c.get("config"), prefix)) return c.json({ error: "invalid", message: "Not a media folder." }, 400);
  const page = await c.var.media.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
  const files = page.objects.filter((o) => IMAGE.test(o.key)).map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded.toISOString() }));
  return c.json({ prefix, files, cursor: page.truncated ? page.cursor : null });
});

/** A year beyond this many list pages (1000 keys each) is listed a month at a time instead. */
const YEAR_PAGES = 50;

library.get("/year", async (c) => {
  const prefix = c.req.query("prefix") ?? "";
  if (!/(?:^|\/)\d{4}\/$/.test(prefix) || !safe(prefix) || !inside(c.get("config"), prefix)) return c.json({ error: "invalid", message: "Not a year folder." }, 400);
  const keys: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; ; page++) {
    if (page === YEAR_PAGES) return c.json({ prefix, months: null });
    const listed = await c.var.media.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
    keys.push(...listed.objects.map((o) => o.key).filter((k) => IMAGE.test(k)));
    if (!listed.truncated) break;
    cursor = listed.cursor;
  }
  const months: Record<string, LibraryImage[]> = {};
  for (const img of groupImages(keys)) {
    const month = /^(\d{2})\//.exec(img.key.slice(prefix.length))?.[1];
    if (month) (months[`${prefix}${month}/`] ??= []).push(img);
  }
  return c.json({ prefix, months });
});

library.get("/attachments", async (c) => {
  const config = c.get("config");
  const cursor = c.req.query("cursor") || undefined;
  const prefix = filesRoot(config.files.path_pattern);
  const page = await c.var.media.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
  const files = page.objects.filter((o) => attachmentKey(config, o.key)).map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded.toISOString() }));
  return c.json({ prefix, files, cursor: page.truncated ? page.cursor : null });
});
