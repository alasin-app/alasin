// SPDX-License-Identifier: MIT
//
// Moving a post or page between its states (spec: publish, archive, delete
// and the Bin). Each change is one commit that moves the file between the
// configured folders; the file must be unchanged since it was read, and the
// destination must not exist. Refused while someone else holds the edit lock.
//
//   POST /api/lifecycle {action, path, sha, lockId?, day?}
//
//   unpublish  published → draft    <posts|pages>/… → <drafts>/<type>s/<new draftId>.md (the folder makes it a draft)
//   archive    published → archived <path> → <archive>/<path>
//   republish  archived → published <archive>/<path> → <path>, lastmod set;
//              refused with no_parent when the page it was under is gone
//   redraft    archived → draft    <archive>/<path> → <drafts>/<type>s/<new draftId>.md,
//              under its old parent page only if that page still exists
//
// Drafts are published with POST /api/drafts/…/publish.

import { type Context, Hono } from "hono";
import { z } from "zod";
import { pageParentOf, usesParent } from "../../shared/page-parent";
import { DRAFT_PARENT, draftInfo, maintainedFields, parseDay, withFields } from "../../shared/publish";
import { ulid } from "../../shared/ulid";
import type { AppEnv } from "../app";
import { ConflictError, Repo } from "../lib/repo";
import { getUserToken } from "../session";
import { draftPath } from "./drafts";
import { lockedBy } from "../lib/lock-check";
import { archivedOrigin, publishedKind } from "../lib/content-paths";
import { menuAncestors, parentPageExists, refuseWithSubpages, withMenuEntry } from "../lib/page-tree";
import { refuseWithPending } from "../lib/pending";

const ACTIONS = ["unpublish", "archive", "republish", "redraft"] as const;
type Action = (typeof ACTIONS)[number];

const body = z.strictObject({
  action: z.enum(ACTIONS),
  path: z.string().max(512),
  sha: z.string().regex(/^[0-9a-f]{40}$/),
  /** The caller's own edit lock, if it holds one. */
  lockId: z.string().max(64).optional(),
  /** The post's day in the author's time zone (YYYY-MM-DD), for the url. */
  day: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const MESSAGES: Record<Action, string> = { unpublish: "Unpublish", archive: "Archive", republish: "Republish", redraft: "Republish as draft" };

export const lifecycle = new Hono<AppEnv>();

lifecycle.post("/", async (c: Context<AppEnv>) => {
  const parsed = body.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: "invalid", message: "Invalid request." }, 400);
  const { action, path, sha, lockId } = parsed.data;
  const config = c.get("config");

  // What the path is, and where it goes.
  const fromArchive = action === "republish" || action === "redraft";
  const origin = fromArchive ? archivedOrigin(config, path) : path;
  const kind = origin ? publishedKind(config, origin) : null;
  if (!origin || !kind) return c.json({ error: "invalid", message: "This can't be done to that file." }, 400);

  // Someone else is editing it.
  const locked = await lockedBy(c, `file:${origin}`, lockId);
  if (locked) return locked;

  const { success } = await c.env.RL_COMMIT.limit({ key: `commit:${c.get("session").uid}` });
  if (!success) return c.json({ error: "rate_limited", message: "Too many saves. Wait a moment and try again." }, 429);

  const { github } = config;
  const repo = new Repo(await getUserToken(c), github.owner, github.repo, github.branch);
  const file = await repo.getFile(path);
  if (!file) return c.json({ error: "not_found", message: "This file no longer exists." }, 404);
  if (file.sha !== sha) return c.json({ error: "conflict", message: "This was changed somewhere else. Reload it to see the latest version." }, 409);
  const info = draftInfo(file.content);
  if (!info) return c.json({ error: "invalid", message: "The front matter can't be read." }, 422);
  if (!fromArchive) {
    const refused = (await refuseWithSubpages(c, repo, path)) ?? (await refuseWithPending(c, repo, [path]));
    if (refused) return refused;
  }
  // The page it was under, when page addresses use {parent}; null if that page is gone.
  const parentOf = async (): Promise<string | null> => {
    if (kind !== "page" || !usesParent(config.site.page_filename)) return "";
    const parent = pageParentOf(config.site.pages_dir, origin);
    return (await parentPageExists(repo, config.site.pages_dir, parent)) ? parent : null;
  };
  const day = parseDay(parsed.data.day) ?? parseDay(info.date) ?? parseDay(new Date().toISOString())!;

  let target: string;
  let content: string;
  let draftId: string | undefined;
  switch (action) {
    case "unpublish":
    case "redraft": {
      draftId = ulid();
      target = draftPath(config, kind, draftId);
      // A page under a parent page goes back under it when it's published
      // again; an archived one whose parent is gone goes to the top level
      // until another page is chosen for "Under".
      const parent = action === "unpublish" ? pageParentOf(config.site.pages_dir, path) : ((await parentOf()) ?? "");
      content = withFields(file.content, [
        ["draft", undefined],
        ["draftId", draftId],
        ...(kind === "page" && usesParent(config.site.page_filename) ? ([[DRAFT_PARENT, parent || undefined]] as [string, unknown][]) : []),
      ]);
      break;
    }
    case "archive":
      target = `${config.archive.dir}/${path}`;
      content = file.content;
      break;
    case "republish":
      if ((await parentOf()) === null) {
        return c.json({ error: "no_parent", message: 'The page this was under no longer exists. Republish it as a draft and choose another page for "Under".' }, 422);
      }
      target = origin;
      content = withFields(file.content, maintainedFields(config, kind, info, day, { url: false }));
      if (kind === "page" && config.site.page_menu) {
        const rel = target.slice(config.site.pages_dir.length + 1);
        content = withMenuEntry(config, rel, content, await menuAncestors(repo, config, rel));
      }
      break;
  }

  try {
    const result = await repo.commit(
      target === path
        ? [{ path, content, expectedSha: sha }]
        : [
            { path: target, content, expectedSha: null },
            { path, content: null, expectedSha: sha },
          ],
      `${MESSAGES[action]} ${kind}: ${(info.title || path).replace(/\s+/g, " ")}`,
    );
    return c.json({ path: target, sha: result.shas[target], commit: result.commit, ...(draftId ? { type: kind, draftId } : {}) });
  } catch (err) {
    if (err instanceof ConflictError) {
      return err.path === target && target !== path
        ? c.json({ error: "exists", message: `Something already exists at ${target}.` }, 409)
        : c.json({ error: "conflict", message: "This was changed somewhere else. Reload it to see the latest version." }, 409);
    }
    throw err;
  }
});
