// SPDX-License-Identifier: MIT
//
// Drafts: posts and pages that aren't published yet, committed to the site
// repository under `[drafts] dir` (outside Hugo's content, so never built):
//
//   <dir>/posts/<draftId>.md
//   <dir>/pages/<draftId>.md
//
// Paths are built here from a validated type and draft ID (a ULID); the client
// never supplies a path.
//
//   GET  /api/drafts                 list drafts
//   GET  /api/drafts/:type/:id       read one
//   PUT  /api/drafts/:type/:id       save (commit) one, optimistic on the blob SHA
//   POST /api/drafts/:type/:id/publish  publish one (see below)
//   GET  /api/drafts/:type/:id/fate     where a draft went that is no longer in the drafts folder

import { Hono, type Context } from "hono";
import { z } from "zod";
import { isUlid } from "../../shared/ulid";
import type { AppEnv } from "../app";
import { ConflictError, Repo } from "../lib/repo";
import { draftPath, planPublish, publishedPathIn } from "../lib/publish-drafts";
import { draftInfo, parseDay } from "../../shared/publish";
import { lockedBy } from "../lib/lock-check";
import { logError } from "../lib/log";
import { getUserToken } from "../session";

export const DRAFT_TYPES = ["post", "page"] as const;
export type DraftType = (typeof DRAFT_TYPES)[number];

/** Largest draft file accepted, in bytes (Markdown text; images are stored separately). */
export const MAX_DRAFT_BYTES = 1024 * 1024;

export { draftPath };

async function repoFor(c: Context<AppEnv>): Promise<Repo> {
  const { github } = c.get("config");
  return new Repo(await getUserToken(c), github.owner, github.repo, github.branch);
}

function params(c: Context<AppEnv>): { type: DraftType; id: string } | null {
  const type = c.req.param("type") as DraftType;
  const id = c.req.param("id") ?? "";
  if (!DRAFT_TYPES.includes(type) || !isUlid(id)) return null;
  return { type, id };
}

const saveBody = z.strictObject({
  content: z.string().max(MAX_DRAFT_BYTES),
  /** Blob SHA of the version being replaced; null for a new draft. */
  sha: z.string().regex(/^[0-9a-f]{40}$/).nullable(),
  /** Title for the commit message. */
  title: z.string().max(200).optional(),
  /** The edit lock this editor holds: saving is refused while someone else holds it. */
  lockId: z.string().max(64).optional(),
});

export const drafts = new Hono<AppEnv>();

drafts.get("/", async (c) => {
  const config = c.get("config");
  const repo = await repoFor(c);
  const list = [];
  for (const type of DRAFT_TYPES) {
    for (const entry of await repo.listDir(`${config.drafts.dir}/${type}s`)) {
      const id = entry.name.replace(/\.md$/, "");
      if (entry.type === "file" && entry.name.endsWith(".md") && isUlid(id)) list.push({ type, id, sha: entry.sha });
    }
  }
  return c.json({ drafts: list });
});

drafts.get("/:type/:id", async (c) => {
  const p = params(c);
  if (!p) return c.json({ error: "not_found", message: "No such draft." }, 404);
  const file = await (await repoFor(c)).getFile(draftPath(c.get("config"), p.type, p.id));
  if (!file) return c.json({ error: "not_found", message: "No such draft." }, 404);
  return c.json({ type: p.type, id: p.id, content: file.content, sha: file.sha });
});

drafts.put("/:type/:id", async (c) => {
  const p = params(c);
  if (!p) return c.json({ error: "not_found", message: "No such draft." }, 404);
  const length = Number(c.req.header("Content-Length") ?? "0");
  if (length > MAX_DRAFT_BYTES * 2) return c.json({ error: "too_large", message: "The draft is too large." }, 413);
  const parsed = saveBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    const tooBig = parsed.error.issues.some((i) => i.code === "too_big" && i.path[0] === "content");
    return tooBig
      ? c.json({ error: "too_large", message: "The draft is too large." }, 413)
      : c.json({ error: "invalid", message: "Invalid draft." }, 400);
  }
  const { content, sha, title, lockId } = parsed.data;
  if (new TextEncoder().encode(content).length > MAX_DRAFT_BYTES) {
    return c.json({ error: "too_large", message: "The draft is too large." }, 413);
  }
  // A draft file always starts with front matter that names its own draft ID.
  if (!/^(---|\+\+\+)\r?\n/.test(content) || !content.includes(p.id)) {
    return c.json({ error: "invalid", message: "The draft's front matter is missing its draft ID." }, 400);
  }

  const locked = await lockedBy(c, `draft:${p.id}`, lockId);
  if (locked) return locked;

  const { success } = await c.env.RL_COMMIT.limit({ key: `commit:${c.get("session").uid}` });
  if (!success) return c.json({ error: "rate_limited", message: "Too many saves. Wait a moment and try again." }, 429);

  const path = draftPath(c.get("config"), p.type, p.id);
  const summary = title?.trim() ? `: ${title.trim().replace(/\s+/g, " ")}` : "";
  try {
    const result = await (await repoFor(c)).commit([{ path, content, expectedSha: sha }], `Save draft ${p.type}${summary}`);
    return c.json({ sha: result.shas[path], commit: result.commit });
  } catch (err) {
    if (err instanceof ConflictError) {
      return c.json(
        { error: "conflict", message: "This draft was changed somewhere else since you opened it. Reload it to see the latest version." },
        409,
      );
    }
    throw err;
  }
});

const publishBody = z.strictObject({
  /** Blob SHA of the saved draft being published (it must be unchanged); null for a draft never saved, with `content`. */
  sha: z.string().regex(/^[0-9a-f]{40}$/).nullable(),
  /**
   * The draft as the editor has it, when it has changes not saved yet: published
   * instead of the saved draft, in the same commit, so the changes aren't first
   * committed to the draft file. Without it, the saved draft is published.
   */
  content: z.string().max(MAX_DRAFT_BYTES).optional(),
  /** The post's day in the author's time zone (YYYY-MM-DD), for folders named by date. */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** The edit lock this editor holds: publishing is refused while someone else holds it. */
  lockId: z.string().max(64).optional(),
  /** A draft page: publish the draft pages under it too, in the same commit (see publish-drafts.ts). */
  tree: z.boolean().optional(),
});

/**
 * Publishing, safe to retry after a failure at any step:
 *
 * 1. Copy the draft images the text uses (and their resized variants) to
 *    MEDIA, under names that are free there; nothing is ever overwritten.
 * 2. In one commit, add the published file at its content path (which must
 *    not exist yet) and remove the draft file (which must be unchanged; a
 *    draft never saved has none).
 * 3. Only after that commit, delete the draft's images from DRAFTS.
 *
 * If step 1 or 2 fails, the draft is untouched; a retry reuses the copies.
 * The text published is the saved draft's, or the editor's when it sends its
 * unsaved changes (`content`): then they are not committed to the draft first,
 * and stay on the device if publishing fails.
 *
 * A draft page with draft pages under it publishes them too with `tree`, all
 * in the one commit; without it they stay drafts, under its folder.
 */
drafts.post("/:type/:id/publish", async (c) => {
  const p = params(c);
  if (!p) return c.json({ error: "not_found", message: "No such draft." }, 404);
  if (Number(c.req.header("Content-Length") ?? "0") > MAX_DRAFT_BYTES * 2) return c.json({ error: "too_large", message: "The draft is too large." }, 413);
  const parsed = publishBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: "invalid", message: "Invalid request." }, 400);
  const given = parsed.data.content;
  if (given === undefined && parsed.data.sha === null) return c.json({ error: "invalid", message: "Invalid request." }, 400);
  if (given !== undefined) {
    if (new TextEncoder().encode(given).length > MAX_DRAFT_BYTES) return c.json({ error: "too_large", message: "The draft is too large." }, 413);
    // As when saving: front matter that names the draft's own ID.
    if (!/^(---|\+\+\+)\r?\n/.test(given) || !given.includes(p.id)) {
      return c.json({ error: "invalid", message: "The draft's front matter is missing its draft ID." }, 400);
    }
  }
  const locked = await lockedBy(c, `draft:${p.id}`, parsed.data.lockId);
  if (locked) return locked;

  const { success } = await c.env.RL_COMMIT.limit({ key: `commit:${c.get("session").uid}` });
  if (!success) return c.json({ error: "rate_limited", message: "Too many saves. Wait a moment and try again." }, 429);

  const config = c.get("config");
  const repo = await repoFor(c);
  const source = draftPath(config, p.type, p.id);
  const file = await repo.getFile(source);
  const changedElsewhere = () =>
    c.json({ error: "conflict", message: "This draft was changed somewhere else since you opened it. Reload it to see the latest version." }, 409);
  if (parsed.data.sha === null) {
    // Never saved: saved meanwhile from another device, it's changed elsewhere.
    if (file) return changedElsewhere();
  } else {
    if (!file) {
      return c.json({ error: "not_found", message: "This draft no longer exists. It may have been published or deleted already." }, 404);
    }
    if (file.sha !== parsed.data.sha) return changedElsewhere();
  }
  const text = given ?? file!.content;
  const info = draftInfo(text);
  const day = parseDay(parsed.data.day) ?? parseDay(info?.date) ?? parseDay(new Date().toISOString())!;

  const plan = await planPublish(c, repo, { type: p.type, id: p.id, text, sha: file?.sha ?? null, day }, { tree: p.type === "page" && !!parsed.data.tree });
  if (plan instanceof Response) return plan;
  const kind = p.type === "post" ? "post" : "page";
  try {
    const result = await repo.commit(plan.changes, plan.message);
    // The drafts' images now live in MEDIA (those they used) or are no longer needed.
    for (const d of plan.published) {
      try {
        const listed = await c.var.drafts.list({ prefix: `${d.id}/`, limit: 1000 });
        if (listed.objects.length) await c.var.drafts.delete(listed.objects.map((o) => o.key));
      } catch (err) {
        // Left for the daily orphan cleanup.
        logError({ rid: c.get("requestId"), event: "draft_media_cleanup_failed", uid: c.get("session").uid }, err);
      }
    }
    return c.json({ path: plan.published[0]!.path, commit: result.commit, published: plan.published, moved: plan.moved });
  } catch (err) {
    if (err instanceof ConflictError) {
      const taken = plan.published.find((d) => d.path === err.path);
      if (taken) return c.json({ error: "exists", message: `A ${taken.id === p.id ? kind : "page"} already exists at ${taken.path}. Change the slug and try again.` }, 409);
      return err.path === source
        ? changedElsewhere()
        : c.json({ error: "conflict", message: "A draft under this page was changed somewhere else meanwhile. Reload and try again." }, 409);
    }
    throw err;
  }
});

/**
 * A draft this device saved earlier is gone from the drafts folder: it was
 * published, moved to the Bin or deleted, maybe from another device. The last
 * commit that touched the draft file tells which, and where it went.
 */
drafts.get("/:type/:id/fate", async (c) => {
  const p = params(c);
  if (!p) return c.json({ error: "not_found", message: "No such draft." }, 404);
  const config = c.get("config");
  const repo = await repoFor(c);
  const source = draftPath(config, p.type, p.id);
  if (await repo.getFile(source)) return c.json({ state: "draft" });
  const change = await repo.lastChangeOf(source);
  if (!change) return c.json({ state: "unknown" });
  // A commit that published several drafts says which went where.
  const trailer = publishedPathIn(change.message, p.id);
  if (trailer) return c.json({ state: "published", path: trailer, exists: (await repo.getFile(trailer)) !== null });
  const moved = change.files.find((f) => f.previous_filename === source);
  if (moved?.filename.startsWith(`${config.bin.dir}/`)) return c.json({ state: "bin", path: moved.filename });
  const dir = p.type === "post" ? config.site.posts_dir : config.site.pages_dir;
  const published = moved?.filename.startsWith(`${dir}/`)
    ? moved.filename
    : change.files.find((f) => f.status === "added" && f.filename.startsWith(`${dir}/`) && f.filename.endsWith(".md"))?.filename;
  if (published) {
    const exists = (await repo.getFile(published)) !== null;
    return c.json({ state: "published", path: published, exists });
  }
  return c.json({ state: "deleted" });
});

