// SPDX-License-Identifier: MIT
//
// Schema of `alasin.toml`. This is the single source of truth for every option:
// the Worker validates its configuration against it at startup, `npm run setup`
// and `npm run build` validate the file before deploying, and the wiki's
// configuration reference (wiki/Configuration.md) is generated from the descriptions here.

import { z } from "zod";

const httpsOrLocalUrl = z
  .url({ protocol: /^https?$/ })
  .refine((u) => u.startsWith("https://") || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(u), {
    message: "must use https:// (http:// is only allowed for localhost)",
  });

/** Origin only (scheme, host, optional port), no path. */
const origin = httpsOrLocalUrl.refine((u) => new URL(u).pathname === "/" && !u.includes("?") && !u.includes("#"), {
  message: "must be an origin without a path, e.g. https://alasin.example.com",
});

/** Repository-relative directory, e.g. `content/posts`. */
const repoDir = z
  .string()
  .min(1)
  .refine((p) => !p.startsWith("/") && !p.endsWith("/") && !p.split("/").some((s) => s === ".." || s === "." || s === ""), {
    message: "must be a relative path inside the repository, without leading or trailing slashes or '..'",
  });

/** A calendar date as a quoted string, e.g. "2026-10-15". */
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date written as \"YYYY-MM-DD\" (in quotes)")
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), { message: "is not a valid date" });

const ghName = z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/, "is not a valid GitHub owner or repository name");

const app = z
  .object({
    url: origin.describe(
      "Canonical public origin of this Alasin deployment. Used for the OAuth callback (`<url>/auth/callback`, which must match the GitHub App), the CSRF `Origin` check and redirects from other hostnames.",
    ),
  })
  .strict()
  .describe("The Alasin deployment itself.");

const site = z
  .object({
    url: httpsOrLocalUrl.describe("Public URL of the Hugo site for the configured branch, used for “View on site” links."),
    posts_dir: repoDir.default("content/posts").describe("Directory of posts in the site repository."),
    pages_dir: repoDir.default("content/pages").describe("Directory of pages in the site repository."),
    post_filename: z
      .string()
      .default("{slug}.md")
      .describe(
        "File name pattern for new posts, relative to `posts_dir`. Placeholders: `{slug}`, `{yyyy}`, `{mm}`, `{dd}`. Must end in `.md`.",
      )
      .refine((s) => s.endsWith(".md") && !s.includes(".."), { message: "must end in .md and must not contain '..'" })
      .refine((s) => !s.includes("{parent}"), { message: "{parent} is only for pages" }),
    page_filename: z
      .string()
      .default("{slug}.md")
      .describe(
        "File name pattern for new pages, relative to `pages_dir`. Placeholders: `{slug}`, `{parent}`. Must end in `.md`. `{parent}` is the folder of the page a new page is created under (e.g. `{parent}/{slug}.md`), empty for a top-level page; with it, writers can choose a parent page and move a page under another, a page whose address changes stays in its folder, and the pages under a page move with it (their `url`, if it follows `page_url`, too, keeping the old one in `aliases`).",
      )
      .refine((s) => s.endsWith(".md") && !s.includes(".."), { message: "must end in .md and must not contain '..'" })
      .refine((s) => !s.includes("{parent}") || s.includes("{slug}"), { message: "a pattern with {parent} must contain {slug}" }),
    cover_field: z
      .string()
      .regex(/^[A-Za-z_][A-Za-z0-9_-]*$/)
      .default("image")
      .describe("Front matter field holding a post's cover image."),
    author_field: z
      .string()
      .regex(/^[A-Za-z_][A-Za-z0-9_-]*$/)
      .default("author")
      .describe("Front matter field for the author's name, as last written: new posts and pages get the user's full name from their GitHub profile."),
    author_id_field: z
      .string()
      .regex(/^[A-Za-z_][A-Za-z0-9_-]*$/)
      .default("author_id")
      .describe("Front matter field for the author's GitHub login, which identifies the author (names can change). Alasin shows the author's current GitHub name for it, and writes that name to `author_field` on saving, so that field keeps the last known name."),
    lastmod_field: z
      .string()
      .regex(/^([A-Za-z_][A-Za-z0-9_-]*)?$/)
      .default("lastmod")
      .describe("Front matter field set to the current time whenever a post or page is published or saved. `\"\"` turns it off."),
    post_url: z
      .string()
      .optional()
      .refine((p) => p === undefined || (p.startsWith("/") && p.includes("{slug}")), { message: "must start with / and contain {slug}" })
      .refine((p) => !p?.includes("{parent}"), { message: "{parent} is only for pages" })
      .describe(
        "If set, the `url` front matter field of published posts follows this pattern, e.g. `/{yyyy}/{mm}/{dd}/{slug}/`. Placeholders: `{slug}`, `{yyyy}`, `{mm}`, `{dd}` (the post date). Set on publishing, and updated when the address or date of a published post is changed. Leave unset if the site uses Hugo's permalinks instead.",
      ),
    page_url: z
      .string()
      .optional()
      .refine((p) => p === undefined || (p.startsWith("/") && p.includes("{slug}")), { message: "must start with / and contain {slug}" })
      .describe("Like `post_url`, for pages, e.g. `/{slug}/`. Placeholders: `{slug}`, `{parent}` (the parent page's folder, as in `page_filename`; e.g. `/{parent}/{slug}/`, which gives `/{slug}/` for a top-level page)."),
    page_menu: z
      .string()
      .regex(/^[A-Za-z][A-Za-z0-9_]*$/)
      .optional()
      .describe(
        "If set, every published page gets an entry in this Hugo menu (e.g. `main`), nested by parent page, kept in its front matter: `identifier` from the page's folder, `parent` the nearest page above it, `weight`. Writers can leave a page out (\"Show in menu\"). Needs `{parent}` in `page_filename`, and a theme with nested menus. Remove a `cascade` that adds pages to the same menu, and run `npm run menu-entries` once to give existing pages their entries. Leave unset if the site defines its menu in its configuration.",
      ),
    page_menu_weight: z
      .number()
      .int()
      .default(40)
      .describe("The `weight` of new entries in `page_menu` (a page's own weight, if it has one, is kept)."),
    front_matter_format: z
      .enum(["yaml", "toml"])
      .default("yaml")
      .describe("Front matter format for new files. Existing files keep the format they already use."),
  })
  .strict()
  .refine((s) => !s.page_menu || s.page_filename.includes("{parent}"), {
    message: "page_menu needs {parent} in page_filename",
    path: ["page_menu"],
  })
  .describe("The Hugo site and its content layout.");

const github = z
  .object({
    owner: ghName.describe("Owner (user or organisation) of the site repository."),
    repo: ghName.describe("Name of the site repository."),
    branch: z.string().min(1).default("main").describe("Branch Alasin reads from and commits to."),
    app_id: z.number().int().positive().describe("ID of the GitHub App used for login. Filled in by `npm run setup`."),
    client_id: z.string().min(1).describe("Client ID of the GitHub App. Filled in by `npm run setup`."),
    installation_id: z
      .number()
      .int()
      .positive()
      .optional()
      .describe("Installation ID of the GitHub App on the site repository, used by the daily cleanup. Filled in by `npm run setup`."),
    team: z
      .string()
      .regex(/^[a-z0-9](?:[a-z0-9_-]{0,99})$/, "is not a team slug (lower-case letters, digits, hyphens and underscores, as in the team's URL)")
      .optional()
      .describe(
        "Slug of a team in the repository's organisation whose members may use the site (only for repositories owned by an organisation). When set, membership of the team is what gives access, in place of write access to the repository; the team needs Write on the repository, and the GitHub App the organisation permission Members: read. Unset: everyone with write access to the repository can log in. Set it in `alasin.toml` for every site, or in a site's `sites/<id>.toml`.",
      ),
  })
  .strict()
  .describe("The site repository and the GitHub App used to log in. Secrets go in Worker secrets, never here.");

const media = z
  .object({
    public_url: httpsOrLocalUrl
      .refine((u) => u.endsWith("/"), { message: "must end with a slash" })
      .describe("Public base URL of the `MEDIA` bucket, ending in `/`. Its origin is added to the Content-Security-Policy."),
    path_pattern: z
      .string()
      .default("{yyyy}/{mm}/{dd}/{name}.{ext}")
      .describe(
        "R2 key pattern for published images. Placeholders: `{yyyy}`, `{mm}`, `{dd}` (from the post date), `{name}` (the original file name, lower-cased and URL-safe; `-2`, `-3`… is added only if that name is already taken), `{ext}` (from the image type). Must match the bucket's existing layout. The media library lists images by month when it starts with `{yyyy}/{mm}/`.",
      )
      .refine((p) => p.includes("{name}") && !p.startsWith("/") && !p.includes(".."), {
        message: "must contain {name}, must not start with '/' and must not contain '..'",
      }),
    content_prefix: z
      .string()
      .default("/img/")
      .describe(
        "How Markdown refers to published images: this prefix followed by the R2 key. Use the site's own convention, e.g. `/img/` when a render hook maps it to the media domain, or the full `public_url`.",
      ),
    cache_control: z
      .string()
      .default("public, max-age=604800")
      .describe("`Cache-Control` header set on images copied to `MEDIA`."),
    browse_prefixes: z
      .array(z.string())
      .default([""])
      .describe("Top-level prefixes of `MEDIA` the media library may list. `\"\"` means the bucket root."),
  })
  .strict()
  .describe(
    "The site's existing public image bucket (`MEDIA` binding). Alasin never overwrites objects there; an image leaves it only when it's deleted in *Media* (orphaned images only), into the Bin.",
  );

const drafts = z
  .object({
    dir: repoDir
      .default("drafts")
      .describe(
        "Directory in the site repository where draft posts and pages are committed until they are published. Must be outside Hugo's content directory, so drafts are never built. Draft images go to the `DRAFTS` R2 bucket, never into git.",
      ),
    cleanup_after_days: z
      .number()
      .int()
      .min(1)
      .max(365)
      .default(7)
      .describe(
        "The nightly cleanup removes a draft's photos from the `DRAFTS` bucket when no draft with that ID exists in the repository (drafts folder or Bin) and nothing in its folder changed for this many days, which protects drafts that exist only on someone's device and editing sessions in progress.",
      ),
    cleanup_cron: z
      .string()
      .regex(/^\S+( \S+){4}$/, "must be a cron expression with five fields")
      .default("17 3 * * *")
      .describe("When the nightly cleanup runs: a cron expression in UTC (Cloudflare Cron Triggers)."),
  })
  .strict()
  .describe("Unpublished drafts: their text is committed to the site repository, their images go to R2.");

const archive = z
  .object({
    dir: repoDir
      .default("archive")
      .describe(
        "Directory in the site repository for archived posts and pages: taken off the site but kept, and can be republished. Each keeps its repository path under this directory (e.g. `archive/content/posts/…`). Must be outside Hugo's content directory.",
      ),
  })
  .strict()
  .describe("Archived posts and pages: off the site, kept in the site repository.");

const bin = z
  .object({
    dir: repoDir
      .default("bin")
      .describe(
        "Directory in the site repository for deleted items until the Bin is emptied. Each keeps the path it was deleted from, so it can be recovered to exactly that place. Must be outside Hugo's content directory. Alasin deletes files from the repository only inside this directory.",
      ),
  })
  .strict()
  .describe("The Bin: deleted posts, pages and drafts stay here, recoverable, until the Bin is emptied.");

const images = z
  .object({
    accepted_types: z
      .array(z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]))
      .default(["image/jpeg", "image/png", "image/webp", "image/gif"])
      .describe("Image types users may upload. SVG is never accepted. HEIC is converted in the browser."),
    max_upload_mb: z.number().positive().max(100).default(25).describe("Maximum size of one uploaded file, in MB."),
    site_config_file: z
      .string()
      .optional()
      .describe(
        "TOML file in the site repository that defines image sizes, shared with the site's own tooling, e.g. `config/_default/params.toml`. Values found there override the ones below.",
      ),
    widths_key: z.string().default("imageWidths").describe("Key in `site_config_file` holding the variant widths."),
    quality_key: z.string().default("imageQuality").describe("Key in `site_config_file` holding the variant quality."),
    max_size_key: z.string().default("imageMaxSize").describe("Key in `site_config_file` holding the main image's longest side."),
    widths: z.array(z.number().int().positive()).default([480, 960, 1600]).describe("Widths of the resized variants, in pixels."),
    variant_format: z.enum(["webp", "jpeg"]).default("webp").describe("Format of the resized variants."),
    variant_name: z
      .string()
      .default("{name}-{width}.{ext}")
      .describe("File name of each variant, next to the main image. Placeholders: `{name}`, `{width}`, `{ext}`."),
    quality: z.number().min(1).max(100).default(80).describe("Encoding quality of the variants (1–100)."),
    max_size: z.number().int().positive().default(2560).describe("Longest side of the main image, in pixels."),
    main_quality: z.number().min(1).max(100).default(85).describe("JPEG quality of the main image (1–100)."),
    keep_exif: z
      .boolean()
      .default(false)
      .describe("Keep EXIF metadata (camera, date) in the main image. GPS location is always removed."),
  })
  .strict()
  .describe("Automatic resizing in the browser.");

const files = z
  .object({
    accepted_types: z
      // Only types src/shared/file-types.ts can recognise by content (a test keeps the two equal).
      .array(z.enum(["application/pdf"]))
      .default([])
      .describe(
        "File types writers may attach to posts and pages, e.g. `[\"application/pdf\"]`. Empty (the default) turns attaching files off. The file's content decides its type. Only types that can't run in a browser can be listed: never HTML, SVG or scripts.",
      ),
    path_pattern: z
      .string()
      .default("files/{yyyy}/{mm}/{name}.{ext}")
      .describe(
        "R2 key pattern for published files, in `MEDIA` next to the images. Placeholders as in `[media] path_pattern`: `{yyyy}`, `{mm}`, `{dd}` (from the post date), `{name}` (the original file name, lower-cased and URL-safe; `-2`, `-3`… only if that name is already taken), `{ext}` (from the file type). Links use `[media] content_prefix`, so the site's link render hook must map it to the media domain as its image hook does, unless `content_prefix` is the full `public_url`.",
      )
      .refine((p) => p.includes("{name}") && !p.startsWith("/") && !p.includes(".."), {
        message: "must contain {name}, must not start with '/' and must not contain '..'",
      }),
    max_upload_mb: z.number().positive().max(100).default(25).describe("Maximum size of one attached file, in MB."),
  })
  .strict()
  .describe("Attaching files (such as PDF documents) to posts and pages: uploaded to the media bucket and linked from the text.");

const editor = z
  .object({
    lock_heartbeat_seconds: z.number().int().min(10).max(600).default(60).describe("How often an open editor renews its lock."),
    lock_expiry_seconds: z
      .number()
      .int()
      .min(30)
      .max(3600)
      .default(180)
      .describe("How long a lock lasts without renewal (closed tab, lost connection). Must be longer than the heartbeat."),
    gallery_shortcode: z.string().regex(/^[A-Za-z0-9_-]+$/).default("gallery").describe("Name of the site's gallery shortcode."),
    gallery_paired: z
      .boolean()
      .default(true)
      .describe("`true` if the gallery wraps Markdown images (`{{< gallery >}} … {{< /gallery >}}`)."),
  })
  .strict()
  .describe("Editor behaviour.");

const categories = z
  .object({
    storage: z
      .enum(["term-pages", "data-file", "front-matter"])
      .default("term-pages")
      .describe(
        "Where the category list lives: `term-pages` (`<dir>/<slug>/_index.md`), `data-file` (a TOML/YAML file listing them) or `front-matter` (only the values used in posts).",
      ),
    path: z.string().default("content/categories").describe("Directory of term pages, or path of the data file."),
    parent_field: z
      .string()
      .regex(/^[A-Za-z_][A-Za-z0-9_-]*$/)
      .default("parent")
      .describe(
        "Field naming a category's parent category (by slug), in its term page's front matter or its data file entry. Categories without it are top-level.",
      ),
    url_pattern: z
      .string()
      .optional()
      .refine((p) => p === undefined || (p.startsWith("/") && (p.includes("{slug}") || p.includes("{path}"))), {
        message: "must start with / and contain {slug} or {path}",
      })
      .describe(
        "If set, new, renamed and moved categories get a `url` field following this pattern (a changed address keeps the old one in `aliases`), e.g. `/category/{path}/`. Placeholders: `{slug}`, `{path}` (the slugs from the top-level category down to this one, joined with /). Leave unset if the site's permalinks are enough.",
      ),
  })
  .strict()
  .describe("Categories. With `term-pages`, they can be added and deleted in the app.");

const ui = z
  .object({
    name: z.string().min(1).max(40).default("Alasin").describe("App name shown to users."),
    accent_color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#007AFF")
      .describe("Accent colour as `#rrggbb`. Defaults to iOS system blue."),
    environment_label: z
      .string()
      .max(12)
      .optional()
      .describe("Badge shown in the app for non-production deployments, e.g. `DEV`. Leave unset in production."),
    default_language: z.enum(["en", "fi"]).default("en").describe("Default UI language. Users can change it in the app."),
  })
  .strict()
  .describe("What users see.");

const security = z
  .object({
    session_idle_days: z.number().positive().max(90).default(7).describe("Log out after this many days without activity."),
    session_max_days: z.number().positive().max(365).default(30).describe("Log out this many days after login, regardless of activity."),
    rotation_reminder_days: z
      .number()
      .int()
      .min(30)
      .max(730)
      .default(180)
      .describe("Remind (in `npm run deploy` and the app's account sheet) to rotate secrets this many days after they were last rotated."),
    session_keys_rotated: isoDate
      .optional()
      .describe("Date the session and token encryption keys were last rotated, `YYYY-MM-DD`. Written by `npm run setup`."),
    github_secrets_rotated: isoDate
      .optional()
      .describe("Date the GitHub App's client secret and private key were last rotated, `YYYY-MM-DD`. Written by `npm run setup`."),
  })
  .strict()
  .describe("Sessions and secret rotation reminders. Rate limits are set in `wrangler.toml` (`[[ratelimits]]`).");

export const configSchema = z
  .object({
    app,
    site,
    github,
    media,
    drafts: drafts.prefault({}),
    archive: archive.prefault({}),
    bin: bin.prefault({}),
    images: images.prefault({}),
    files: files.prefault({}),
    editor: editor.prefault({}),
    categories: categories.prefault({}),
    ui: ui.prefault({}),
    security: security.prefault({}),
  })
  .strict()
  .superRefine((c, ctx) => {
    if (c.editor.lock_expiry_seconds <= c.editor.lock_heartbeat_seconds) {
      ctx.addIssue({
        code: "custom",
        path: ["editor", "lock_expiry_seconds"],
        message: "must be longer than editor.lock_heartbeat_seconds",
      });
    }
    if (c.security.session_idle_days > c.security.session_max_days) {
      ctx.addIssue({
        code: "custom",
        path: ["security", "session_idle_days"],
        message: "must not be longer than security.session_max_days",
      });
    }
    // Drafts, archive and Bin are separate folders that Hugo never builds.
    const inside = (dir: string, parent: string) => dir === parent || dir.startsWith(`${parent}/`) || parent.startsWith(`${dir}/`);
    const unbuilt = [
      ["drafts", c.drafts.dir, "drafts"],
      ["archive", c.archive.dir, "archived items"],
      ["bin", c.bin.dir, "items in the Bin"],
    ] as const;
    unbuilt.forEach(([section, dir, what], i) => {
      for (const key of ["posts_dir", "pages_dir"] as const) {
        if (inside(dir, c.site[key])) {
          ctx.addIssue({
            code: "custom",
            path: [section, "dir"],
            message: `must be outside site.${key} ("${c.site[key]}"), or Hugo would publish ${what}`,
          });
        }
      }
      if (dir === "content" || dir.startsWith("content/")) {
        ctx.addIssue({ code: "custom", path: [section, "dir"], message: "must be outside Hugo's content directory" });
      }
      for (const [other, otherDir] of unbuilt.slice(0, i)) {
        if (inside(dir, otherDir)) {
          ctx.addIssue({ code: "custom", path: [section, "dir"], message: `must be separate from ${other}.dir ("${otherDir}")` });
        }
      }
    });
  });

export type AlasinConfig = z.output<typeof configSchema>;
export type AlasinConfigInput = z.input<typeof configSchema>;

export class ConfigError extends Error {
  constructor(
    message: string,
    readonly issues: string[],
  ) {
    super(message);
    this.name = "ConfigError";
  }
}

/** Human-readable issue list: `github.app_id: Invalid input: expected number, received string`. */
export function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((i) => {
    const path = i.path.map((p) => (typeof p === "number" ? `[${p}]` : String(p))).join(".").replace(/\.\[/g, "[");
    return `${path || "(top level)"}: ${i.message}`;
  });
}

/**
 * Validates a parsed configuration. `source` names the file in error messages.
 * Throws ConfigError listing every problem.
 */
/**
 * Tables that were removed but are still accepted, and ignored, so that an
 * alasin.toml written for an older version loads until `npm run setup`
 * removes them (scripts/lib/migrate.ts). `[preview]`: its css_url was never used.
 */
const IGNORED_TABLES = ["preview"];

export function parseConfig(input: unknown, source = "alasin.toml"): AlasinConfig {
  const current =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? Object.fromEntries(Object.entries(input).filter(([k]) => !IGNORED_TABLES.includes(k)))
      : input;
  const result = configSchema.safeParse(current);
  if (!result.success) {
    const issues = formatIssues(result.error);
    throw new ConfigError(
      `${source} is not valid:\n${issues.map((i) => `  - ${i}`).join("\n")}\nSee alasin.example.toml for every option, its type and an example.`,
      issues,
    );
  }
  return result.data;
}

type Mergeable = Record<string, unknown>;

function isPlainObject(v: unknown): v is Mergeable {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Deep-merges tables; arrays and scalars in `override` replace the base value. */
export function deepMerge(base: Mergeable, override: Mergeable): Mergeable {
  const out: Mergeable = { ...base };
  for (const [k, v] of Object.entries(override)) {
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? deepMerge(out[k] as Mergeable, v) : v;
  }
  return out;
}

/**
 * Applies an `[env.<name>]` override table and removes the `env` table.
 * Without an environment name, the top-level values are used as they are.
 */
export function selectEnvironment(raw: Mergeable, envName: string | undefined): Mergeable {
  const { env, ...base } = raw;
  if (!envName) return base;
  const envs = isPlainObject(env) ? env : {};
  const override = envs[envName];
  if (override === undefined) return base;
  if (!isPlainObject(override)) throw new ConfigError(`[env.${envName}] must be a table`, [`env.${envName}: must be a table`]);
  return deepMerge(base, override);
}
