// SPDX-License-Identifier: MIT
//
// The Bin for published images and attached files. Deleting an image (an
// orphaned one, picked in *Media*) moves it and its size variants (a file:
// only itself) out of the public MEDIA bucket into
// the private DRAFTS bucket under `media-bin/<its key>`, so it's off the site
// but can be recovered to exactly that key. Only "Delete permanently" and
// "Empty Bin" remove images for good, and only there. Recovering never
// overwrites: if something new is at the key, it stays in the Bin.
//
//   GET  /api/media-bin              the images (variants grouped) and files in the Bin, with who deleted them when
//   GET  /api/media-bin/file?key=    an image, variant or file in the Bin, to logged-in users only, never cached
//   POST /api/media-bin/delete  {keys}  → {deleted}  (MEDIA keys of main images or files nothing uses, at most 20)
//   POST /api/media-bin/recover {key}   → {key}
//   POST /api/media-bin/purge   {keys}  → {removed}  (at most 100)

import { type Context, Hono } from "hono";
import { z } from "zod";
import type { AlasinConfig } from "../../shared/config/schema";
import { groupImages } from "../../shared/media-library";
import { storedFileResponse } from "../lib/stored-file";
import type { AppEnv } from "../app";
import { ATTACHMENT } from "../../shared/file-types";
import { attachmentKey, IMAGE, inside, safe } from "./library";
import { readContentFolders } from "./content";
import { markdownFiles, mediaKeysIn, mediaUsage } from "../../shared/media-usage";
import { getUserToken } from "../session";

/** Where deleted images are kept in DRAFTS. Not a draft ID, so the nightly cleanup leaves it alone. */
export const MEDIA_BIN = "media-bin/";

/** Custom metadata on a binned main image (removed again when it's recovered). */
const DELETED_BY = "alasinDeletedBy";
const DELETED_AT = "alasinDeletedAt";

const stemOf = (key: string) => key.replace(/\.[A-Za-z0-9]+$/, "");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const imageKey = (config: AlasinConfig, key: string) => safe(key) && IMAGE.test(key) && inside(config, key);

/** What Media may move to the Bin and back: images in the browsed folders, and files in theirs. */
const mediaKey = (config: AlasinConfig, key: string) => imageKey(config, key) || attachmentKey(config, key);

/**
 * The image and its variants (`<stem>-<width>.<ext>`, images only) among the
 * objects under `prefix`; a file has none, so it's only itself.
 */
async function withVariants(bucket: R2Bucket, prefix: string, key: string): Promise<string[]> {
  if (ATTACHMENT.test(key)) return (await bucket.head(prefix + key)) ? [prefix + key] : [];
  const variant = new RegExp(`^${escape(prefix + stemOf(key))}-\\d{2,5}\\.(?:jpe?g|png|webp|gif|avif)$`, "i");
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: prefix + stemOf(key), limit: 1000, ...(cursor ? { cursor } : {}) });
    keys.push(...page.objects.map((o) => o.key).filter((k) => k === prefix + key || variant.test(k)));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys;
}

/**
 * Copies an object to a key that must be free: false, copying nothing, if
 * something is there (it appeared after the caller checked, #544). Nothing is
 * ever overwritten, in MEDIA or in the Bin.
 */
async function copy(from: R2Bucket, fromKey: string, to: R2Bucket, toKey: string, metadata: (m: Record<string, string>) => Record<string, string>): Promise<boolean> {
  const object = await from.get(fromKey);
  if (!object) throw new Error(`${fromKey} vanished while being moved`);
  const written = await to.put(toKey, await object.arrayBuffer(), {
    httpMetadata: object.httpMetadata,
    customMetadata: metadata(object.customMetadata ?? {}),
    onlyIf: { etagDoesNotMatch: "*" },
  });
  return written !== null;
}

/**
 * Copies all of `objects` (an image and its sizes) to their keys in `to`.
 * If one is taken meanwhile, the copies this made are removed again and it
 * answers false: the item stays where it was.
 */
async function copyAll(from: R2Bucket, to: R2Bucket, objects: string[], toKey: (k: string) => string, metadata: (k: string, m: Record<string, string>) => Record<string, string>): Promise<boolean> {
  const made: string[] = [];
  for (const o of objects) {
    if (!(await copy(from, o, to, toKey(o), (m) => metadata(o, m)))) {
      if (made.length) await to.delete(made);
      return false;
    }
    made.push(toKey(o));
  }
  return true;
}

/**
 * The first file of the site's content that uses each of `keys` (its size
 * variants included), as the app decides it in *Media*: one GitHub request,
 * of the repository as it is now (#547).
 */
async function usedBy(c: Context<AppEnv>, keys: string[]): Promise<Map<string, string>> {
  const config = c.get("config");
  const media = { contentPrefix: config.media.content_prefix, publicUrl: config.media.public_url };
  const found = new Map<string, string>();
  for (const { dir, entries } of await readContentFolders(await getUserToken(c), config)) {
    for (const f of markdownFiles(entries)) {
      const uses = mediaUsage([mediaKeysIn(f.text, media)]);
      for (const key of keys) if (!found.has(key) && uses(key)) found.set(key, `${dir}/${f.rel}`);
    }
  }
  return found;
}

async function limited(c: Context<AppEnv>): Promise<boolean> {
  const { success } = await c.env.RL_COMMIT.limit({ key: `commit:${c.get("session").uid}` });
  return !success;
}

export const mediaBin = new Hono<AppEnv>();

mediaBin.get("/", async (c) => {
  const keys: string[] = [];
  const files: { key: string; size: number }[] = [];
  const deleted = new Map<string, { by: string; at: string }>();
  let cursor: string | undefined;
  do {
    const page = await c.var.drafts.list({ prefix: MEDIA_BIN, limit: 1000, include: ["customMetadata"], ...(cursor ? { cursor } : {}) });
    for (const o of page.objects) {
      const key = o.key.slice(MEDIA_BIN.length);
      if (ATTACHMENT.test(key)) files.push({ key, size: o.size });
      else if (IMAGE.test(key)) keys.push(key);
      else continue;
      const m = o.customMetadata ?? {};
      if (m[DELETED_AT]) deleted.set(key, { by: m[DELETED_BY] ?? "", at: m[DELETED_AT] });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  const who = (key: string) => ({ deletedBy: deleted.get(key)?.by ?? "", deletedAt: deleted.get(key)?.at ?? "" });
  const images = groupImages(keys).map((img) => ({ ...img, ...who(img.key) }));
  return c.json({ images, files: files.map((f) => ({ ...f, ...who(f.key) })) });
});

mediaBin.get("/file", async (c) => {
  const key = c.req.query("key") ?? "";
  const file = ATTACHMENT.test(key);
  if (!safe(key) || !(IMAGE.test(key) || file)) return c.json({ error: "not_found", message: "No such file." }, 404);
  const object = await c.var.drafts.get(MEDIA_BIN + key);
  if (!object) return c.json({ error: "not_found", message: "No such file." }, 404);
  return storedFileResponse(object, key) ?? c.json({ error: "not_found", message: "No such file." }, 404);
});

mediaBin.post("/delete", async (c) => {
  const parsed = z.strictObject({ keys: z.array(z.string()).min(1).max(20) }).safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: "invalid", message: "Invalid request." }, 400);
  const config = c.get("config");
  const keys = [...new Set(parsed.data.keys)];
  if (keys.some((k) => !mediaKey(config, k))) return c.json({ error: "invalid", message: "Only images and files in the media library can be deleted." }, 400);
  if (await limited(c)) return c.json({ error: "rate_limited", message: "Too many saves. Wait a moment and try again." }, 429);

  // Everything is checked before anything moves. Only what nothing uses: the app offers nothing else, but its list can be old.
  const used = await usedBy(c, keys);
  const inUse = keys.find((k) => used.has(k));
  if (inUse) return c.json({ error: "in_use", message: `${inUse} is used in ${used.get(inUse)}. Only images and files nothing uses can be deleted.`, key: inUse, path: used.get(inUse) }, 409);
  const moves: { key: string; objects: string[] }[] = [];
  for (const key of keys) {
    const objects = await withVariants(c.var.media, "", key);
    if (!objects.includes(key)) return c.json({ error: "not_found", message: `${key} is no longer in the media bucket.`, key }, 404);
    if ((await withVariants(c.var.drafts, MEDIA_BIN, key)).length) {
      return c.json({ error: "exists", message: `An earlier copy of ${key} is already in the Bin. Delete that one permanently or recover it first.`, key }, 409);
    }
    moves.push({ key, objects });
  }

  const session = c.get("session");
  const at = new Date().toISOString();
  const deleted: string[] = [];
  for (const { key, objects } of moves) {
    // Into the Bin first, so a failure never loses an image; then out of MEDIA.
    const moved = await copyAll(c.var.media, c.var.drafts, objects, (o) => MEDIA_BIN + o, (o, m) =>
      o === key ? { ...m, [DELETED_BY]: session.name || session.login, [DELETED_AT]: at } : m,
    );
    if (!moved) {
      return c.json({ error: "exists", message: `An earlier copy of ${key} is already in the Bin. Delete that one permanently or recover it first.`, key, deleted }, 409);
    }
    await c.var.media.delete(objects);
    deleted.push(key);
  }
  return c.json({ deleted });
});

mediaBin.post("/recover", async (c) => {
  const parsed = z.strictObject({ key: z.string() }).safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: "invalid", message: "Invalid request." }, 400);
  const config = c.get("config");
  const { key } = parsed.data;
  if (!mediaKey(config, key)) return c.json({ error: "invalid", message: "This isn't in the Bin." }, 400);
  if (await limited(c)) return c.json({ error: "rate_limited", message: "Too many saves. Wait a moment and try again." }, 429);

  const objects = await withVariants(c.var.drafts, MEDIA_BIN, key);
  if (!objects.includes(MEDIA_BIN + key)) return c.json({ error: "not_found", message: "This is no longer in the Bin." }, 404);
  // MEDIA is never overwritten: anything new at the image's key or one of its variants' keeps it in the Bin.
  for (const o of objects) {
    if (await c.var.media.head(o.slice(MEDIA_BIN.length))) return c.json({ error: "exists", message: `Something new is at ${key} now.`, key }, 409);
  }
  const strip = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== DELETED_BY && k !== DELETED_AT));
  // Something new may still appear before the copy: then nothing is replaced and it stays in the Bin.
  if (!(await copyAll(c.var.drafts, c.var.media, objects, (o) => o.slice(MEDIA_BIN.length), (_, m) => strip(m)))) {
    return c.json({ error: "exists", message: `Something new is at ${key} now.`, key }, 409);
  }
  await c.var.drafts.delete(objects);
  return c.json({ key });
});

mediaBin.post("/purge", async (c) => {
  const parsed = z.strictObject({ keys: z.array(z.string()).min(1).max(100) }).safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: "invalid", message: "Invalid request." }, 400);
  const config = c.get("config");
  const keys = [...new Set(parsed.data.keys)];
  if (keys.some((k) => !mediaKey(config, k))) return c.json({ error: "invalid", message: "Only images and files in the Bin can be deleted permanently." }, 400);
  if (await limited(c)) return c.json({ error: "rate_limited", message: "Too many saves. Wait a moment and try again." }, 429);

  // Only inside the Bin: every key here starts with MEDIA_BIN.
  let removed = 0;
  for (const key of keys) {
    const objects = await withVariants(c.var.drafts, MEDIA_BIN, key);
    if (!objects.length) continue;
    await c.var.drafts.delete(objects);
    removed++;
  }
  return c.json({ removed });
});
