// SPDX-License-Identifier: MIT
// Authenticated JSON API. Every route requires a valid session; state-changing
// routes are additionally CSRF-checked (see app.ts). A site's routes are under
// /api/sites/<id>/ with sites/, and under /api/ with one site (lib/site-context.ts).

import { Hono } from "hono";
import type { AppEnv } from "../app";
import { requireSession, siteAccess } from "../session";
import { checkSites, useSite } from "../lib/site-context";
import { housekeepingDue } from "../../shared/housekeeping";
import { bin } from "./bin";
import { categories } from "./categories";
import { content } from "./content";
import { drafts } from "./drafts";
import { lifecycle } from "./lifecycle";
import { locks } from "./locks";
import { library } from "./library";
import { mediaBin } from "./media-bin";
import { publish } from "./publish";
import { media } from "./media";
import { site } from "./site";
import { users } from "./users";

export const api = new Hono<AppEnv>();

api.use("*", async (c, next) => {
  await next();
  if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
});
api.use("*", requireSession());

api.get("/me", checkSites(), (c) => {
  const config = c.get("config");
  const s = c.get("session");
  const { multi, sites } = c.get("deployment");
  // The sites the user can write for, as last confirmed.
  const mine = sites.filter((site) => siteAccess(s, site.id, multi) !== undefined);
  return c.json({
    user: { id: s.uid, login: s.login, name: s.name, avatar: `/api/avatar/${s.uid}` },
    version: __ALASIN_VERSION__,
    environment: config.ui.environment_label ?? null,
    // The one site, or the first of the user's (until the app chooses among them).
    site: { url: (mine[0] ?? sites[0]!).config.site.url },
    multi,
    sites: mine.map((site) => ({ id: site.id, url: site.config.site.url })),
    housekeeping: housekeepingDue(config),
  });
});

const AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const AVATAR_MAX_BYTES = 256 * 1024;

/** How long an avatar is kept, at the edge and in the browser: as long as GitHub's own CDN keeps it, so a new picture shows within minutes. */
const AVATAR_SECONDS = 300;
/**
 * Part of the upstream URL, so it's also the edge cache key: changed when the
 * caching rules do, since copies cached earlier keep their old lifetime (a day
 * before this was 2). GitHub ignores it.
 */
const AVATAR_REVISION = 2;

// GitHub avatars are proxied so the CSP doesn't have to allow a third-party origin.
api.get("/avatar/:id{[0-9]{1,12}}", async (c) => {
  const size = c.req.query("s") === "40" ? 40 : 96;
  const upstream = await fetch(`https://avatars.githubusercontent.com/u/${c.req.param("id")}?s=${size}&v=4&r=${AVATAR_REVISION}`, {
    headers: { "User-Agent": "Alasin" },
    cf: { cacheTtl: AVATAR_SECONDS, cacheEverything: true },
  });
  const type = (upstream.headers.get("Content-Type") ?? "").split(";")[0]!.trim();
  const length = Number(upstream.headers.get("Content-Length") ?? "0");
  if (!upstream.ok || !AVATAR_TYPES.has(type) || length > AVATAR_MAX_BYTES) return c.body(null, 404);
  // GitHub's ETag lets the browser check for a new picture cheaply once its copy is old.
  const etag = upstream.headers.get("ETag");
  const cache = { "Cache-Control": `private, max-age=${AVATAR_SECONDS}`, ...(etag ? { ETag: etag } : {}) };
  if (etag && c.req.header("If-None-Match") === etag) return c.body(null, 304, cache);
  const body = await upstream.arrayBuffer();
  if (body.byteLength > AVATAR_MAX_BYTES) return c.body(null, 404);
  return c.body(body, 200, { "Content-Type": type, ...cache });
});

/** A site's routes. */
const perSite = new Hono<AppEnv>();
perSite.use("*", useSite());
perSite.route("/bin", bin);
perSite.route("/categories", categories);
perSite.route("/content", content);
perSite.route("/drafts", drafts);
perSite.route("/lifecycle", lifecycle);
perSite.route("/locks", locks);
perSite.route("/draft-media", media);
perSite.route("/media", library);
perSite.route("/media-bin", mediaBin);
perSite.route("/publish", publish);
perSite.route("/site", site);
perSite.route("/users", users);

api.route("/sites/:site", perSite);
api.route("/", perSite);

api.all("*", (c) => c.json({ error: "not_found", message: "No such API route." }, 404));
