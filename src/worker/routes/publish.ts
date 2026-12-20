// SPDX-License-Identifier: MIT
//
// Publishing everything saved, in one commit (so the site builds once):
// pending changes to published posts and pages, and drafts (a draft page with
// the draft pages under it). Each item is checked first, and one that can't go
// (changed elsewhere, someone else editing it, a missing photo, …) is held
// back with its reason while the rest are published.
//
//   POST /api/publish {items: [...]} → {commit?, published: [...], held: [...]}
//
// A pending change replaces its file as saving it directly would
// (update-file.ts): only if the published file is still the version the change
// was made from (`draftBase`). A draft is published as POST /api/drafts/…/publish
// does, with the pages under it.

import { type Context, Hono } from "hono";
import { z } from "zod";
import { parseFields, splitFrontMatter } from "../../shared/frontmatter";
import { draftInfo, parseDay, stripPending } from "../../shared/publish";
import { isUlid } from "../../shared/ulid";
import type { AppEnv } from "../app";
import { binnedDraftIds } from "../lib/draft-ids";
import { lockedBy } from "../lib/lock-check";
import { logError } from "../lib/log";
import { type DraftFile, planPublish, readDrafts } from "../lib/publish-drafts";
import { ConflictError, type FileChange, Repo } from "../lib/repo";
import { planUpdate } from "../lib/update-file";
import { getUserToken } from "../session";

/** Items in one publish: each costs a few GitHub requests, and a Worker request has few. */
export const MAX_PUBLISH_ITEMS = 20;
/** Largest text sent with an item, in bytes. */
const MAX_TEXT_BYTES = 1024 * 1024;
/**
 * GitHub requests planning may use: a Worker request may make 50 (Free plan),
 * and the commit needs about ten of its own. Items past it wait for the next go.
 */
const REQUEST_BUDGET = 32;
/** Commits tried when items turn out to have changed meanwhile; then the rest is held back too. */
const MAX_COMMIT_TRIES = 3;

const SHA = z.string().regex(/^[0-9a-f]{40}$/);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ID = z.string().refine(isUlid);

const item = z.discriminatedUnion("kind", [
  /**
   * A pending change of the published file at `path`. With `content`, the
   * editor's unsaved text is published instead of the saved change (or with no
   * saved change: `sha` null, `base` the published version it was made from),
   * so it isn't first committed as a pending change.
   */
  z.strictObject({
    kind: z.literal("change"),
    path: z.string().max(512),
    id: ID,
    sha: SHA.nullable(),
    base: SHA.optional(),
    content: z.string().max(MAX_TEXT_BYTES).optional(),
    day: DAY.optional(),
    lockId: z.string().max(64).optional(),
  }),
  /** A draft (a page with the draft pages under it). */
  z.strictObject({ kind: z.literal("draft"), type: z.enum(["post", "page"]), id: ID, sha: SHA, day: DAY.optional(), lockId: z.string().max(64).optional() }),
]);
const body = z.strictObject({ items: z.array(item).min(1).max(MAX_PUBLISH_ITEMS) });
type Item = z.infer<typeof item>;

export interface Published {
  kind: "change" | "draft";
  type: "post" | "page";
  id: string;
  title: string;
  /** Where it is now. */
  path: string;
}

export interface Held {
  kind: "change" | "draft";
  id: string;
  error: string;
  message: string;
}

/** What publishing one item takes. */
interface Planned {
  item: Item;
  changes: FileChange[];
  published: Published[];
  message: string;
}

const rawField = (text: string, key: string) => {
  const split = splitFrontMatter(text);
  return split ? String(parseFields(split.format, split.raw).get(key) ?? "") : "";
};

async function refusalOf(res: Response): Promise<{ error: string; message: string }> {
  const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  return { error: data.error ?? "error", message: data.message ?? "This can't be published." };
}

export const publish = new Hono<AppEnv>();

publish.post("/", async (c: Context<AppEnv>) => {
  const parsed = body.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: "invalid", message: "Invalid request." }, 400);
  const { success } = await c.env.RL_COMMIT.limit({ key: `commit:${c.get("session").uid}` });
  if (!success) return c.json({ error: "rate_limited", message: "Too many saves. Wait a moment and try again." }, 429);

  const config = c.get("config");
  const { github } = config;
  const repo = new Repo(await getUserToken(c), github.owner, github.repo, github.branch);
  const items = parsed.data.items;

  // Every draft and pending change, and the published files the changes are of: three requests.
  const drafts = new Map<string, DraftFile>();
  for (const type of ["post", "page"] as const) {
    if (items.some((i) => (i.kind === "draft" ? i.type === type : true))) for (const d of await readDrafts(repo, config, type)) drafts.set(d.id, d);
  }
  const pages = [...drafts.values()].filter((d) => d.type === "page" && !d.pending);
  const publishedFiles = await repo.readFiles(items.flatMap((i) => (i.kind === "change" ? [i.path] : [])));
  // Drafts in the Bin, whose IDs unsaved changes can't take (their photos would go with the change): two more.
  const binned = items.some((i) => i.kind === "change" && i.sha === null) ? await binnedDraftIds(repo, config) : new Set<string>();

  const held: Held[] = [];
  const hold = (i: Item, error: string, message: string) => held.push({ kind: i.kind, id: i.id, error, message });
  const selected = new Set(items.filter((i) => i.kind === "draft").map((i) => i.id));
  const plans: Planned[] = [];

  for (const i of items) {
    // A page that moves, with what is under it, takes several requests: stop before running out.
    if (repo.requests >= REQUEST_BUDGET) {
      hold(i, "later", `"${drafts.get(i.id)?.info.title || (i.kind === "change" ? i.path : i.id)}" didn't fit in this go. Publish it again.`);
      continue;
    }
    const d = drafts.get(i.id);
    const title = d?.info.title || (i.kind === "change" ? i.path : i.id);
    if (i.kind === "change" && i.sha === null) {
      // Unsaved changes with no saved pending change: there must still be none.
      if (!i.content || !i.base || d || [...drafts.values()].some((x) => x.pending?.of === i.path)) {
        hold(i, "conflict", `Changes to "${title}" were saved somewhere else meanwhile. Reload and try again.`);
        continue;
      }
      if (binned.has(i.id)) {
        hold(i, "invalid", `"${title}" has an invalid editing session. Reload and try again.`);
        continue;
      }
    } else {
      if (!d || (i.kind === "change" ? d.pending?.of !== i.path : d.type !== i.type || d.pending)) {
        hold(i, "not_found", `"${title}" is no longer there. It may have been published or discarded already.`);
        continue;
      }
      if (d.sha !== i.sha) {
        hold(i, "conflict", `"${title}" was saved again somewhere else. Reload and try again.`);
        continue;
      }
    }
    // A draft page under a draft page that is published too goes with it.
    if (i.kind === "draft" && d?.info.parentDraft && isUnderSelected(d, drafts, selected)) continue;

    let plan: Planned | Response;
    if (i.kind === "draft") {
      if (!d) continue;
      const locked = await lockedBy(c, `draft:${i.id}`, i.lockId, `"${title}"`);
      if (locked) {
        hold(i, "locked", (await refusalOf(locked)).message);
        continue;
      }
      const day = parseDay(i.day) ?? parseDay(d.info.date) ?? parseDay(new Date().toISOString())!;
      const p = await planPublish(c, repo, { type: i.type, id: i.id, text: d.text, sha: d.sha, day }, { tree: i.type === "page", pages });
      plan =
        p instanceof Response
          ? p
          : { item: i, changes: p.changes, message: p.message.split("\n")[0]!, published: p.published.map((x) => ({ kind: "draft" as const, ...x })) };
    } else {
      const file = publishedFiles.get(i.path);
      if (!file) {
        hold(i, "not_found", `The published "${title}" no longer exists. Discard these changes.`);
        continue;
      }
      const base = i.base ?? d!.pending!.base;
      if (file.sha !== base) {
        hold(i, "changed_elsewhere", `"${title}" was changed on the site since these changes were made. Open it to compare.`);
        continue;
      }
      const locked = await lockedBy(c, `file:${i.path}`, i.lockId, `"${title}"`);
      if (locked) {
        hold(i, "locked", (await refusalOf(locked)).message);
        continue;
      }
      const content = i.content ?? stripPending(d!.text);
      if (!draftInfo(content)) {
        hold(i, "invalid", `The front matter of "${title}" can't be read.`);
        continue;
      }
      // A new address or date moves the file, as saving it would.
      const updateUrl = rawField(content, "slug") !== rawField(file.text, "slug") || rawField(content, "date") !== rawField(file.text, "date");
      const p = await planUpdate(c, repo, { path: i.path, sha: file.sha, content, day: i.day, updateUrl });
      plan =
        p instanceof Response
          ? p
          : {
              item: i,
              // Sent inline: the commit makes no request per file.
              changes: [...p.changes.map((ch) => (ch.content !== null ? { ...ch, inline: true } : ch)), ...(d ? [{ path: d.path, content: null, expectedSha: d.sha }] : [])],
              message: p.message,
              published: [{ kind: "change", type: p.kind, id: i.id, title: draftInfo(content)?.title || i.path, path: p.target }],
            };
    }
    if (plan instanceof Response) {
      const r = await refusalOf(plan);
      hold(i, r.error, `"${title}": ${r.message}`);
      continue;
    }
    // Two items that would change the same file: the first goes.
    const taken = new Set(plans.flatMap((p) => p.changes.map((ch) => ch.path)));
    if (plan.changes.some((ch) => taken.has(ch.path))) {
      hold(i, "overlaps", `"${title}" changes the same files as another item. Publish it on its own afterwards.`);
      continue;
    }
    plans.push(plan);
  }

  // One commit; an item that turns out to have changed meanwhile is held back and the rest tried again.
  let commit: string | undefined;
  for (let tries = 0; plans.length; tries++) {
    if (tries >= MAX_COMMIT_TRIES) {
      for (const p of plans.splice(0)) hold(p.item, "conflict", `"${p.published[0]!.title}" couldn't be published: the site kept changing meanwhile. Try again.`);
      break;
    }
    const published = plans.flatMap((p) => p.published);
    const message =
      plans.length === 1 && plans[0]!.published.length === 1
        ? plans[0]!.message
        : `Publish ${published.length} ${published.length === 1 ? "change" : "changes"}\n\n${published.map((p) => `- ${p.title.replace(/\s+/g, " ")}`).join("\n")}\n\n${published
            .filter((p) => p.kind === "draft")
            .map((p) => `Alasin-Published: ${p.id} ${p.path}`)
            .join("\n")}`.trimEnd();
    try {
      commit = (await repo.commit(plans.flatMap((p) => p.changes), message)).commit;
      break;
    } catch (err) {
      if (!(err instanceof ConflictError)) throw err;
      const at = plans.findIndex((p) => p.changes.some((ch) => ch.path === err.path));
      if (at < 0) throw err;
      const [p] = plans.splice(at, 1);
      const created = p!.changes.find((ch) => ch.path === err.path)!.expectedSha === null;
      hold(
        p!.item,
        created ? "exists" : "conflict",
        created ? `Something already exists at ${err.path}. Change the address of "${p!.published[0]!.title}".` : `"${p!.published[0]!.title}" was changed somewhere else meanwhile. Reload and try again.`,
      );
    }
  }

  const published = plans.flatMap((p) => p.published);
  // The photos of what was published now live in MEDIA.
  for (const id of new Set(published.map((p) => p.id))) {
    try {
      const listed = await c.var.drafts.list({ prefix: `${id}/`, limit: 1000 });
      if (listed.objects.length) await c.var.drafts.delete(listed.objects.map((o) => o.key));
    } catch (err) {
      logError({ rid: c.get("requestId"), event: "draft_media_cleanup_failed", uid: c.get("session").uid }, err);
    }
  }
  return c.json({ ...(commit ? { commit } : {}), published, held });
});

/** Whether a draft page is under (at any depth) a draft that is being published. */
function isUnderSelected(d: DraftFile, drafts: Map<string, DraftFile>, selected: Set<string>): boolean {
  const seen = new Set<string>();
  for (let id = d.info.parentDraft; id && !seen.has(id); id = drafts.get(id)?.info.parentDraft ?? null) {
    if (selected.has(id)) return true;
    seen.add(id);
  }
  return false;
}
