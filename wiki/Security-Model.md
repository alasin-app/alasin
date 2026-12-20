This page is for contributors and reviewers. It lists what Alasin protects, from whom, and the rules that do it, each tied to a requirement of the standard and to the tests that keep it true. For what Alasin does for your site, read [Security](Security.md); for how security work is done, [Security Practices](Security-Practices.md).

## Scope and level

- **In scope:** Alasin itself: the Worker, the web app, the setup and deploy scripts and the default configuration, as in [SECURITY.md](https://github.com/alasin-app/alasin/blob/main/SECURITY.md).
- **Target:** [OWASP ASVS 5.0.0](https://github.com/OWASP/ASVS/tree/v5.0.0), Level 2. The IDs below are from the official 5.0.0 list.
- **Out of scope:** the operator's own Cloudflare and GitHub account settings, and someone with write access to the site repository attacking their own site (they can already change it on GitHub).

## Assets

| Asset | Where it is |
| --- | --- |
| GitHub access and refresh tokens (user-to-server) | KV, encrypted with AES-GCM |
| Sessions | KV records, referred to by an encrypted `__Host-` cookie |
| The site repository: content, `drafts/`, `archive/`, `bin/` | GitHub; write access to it is the permission to sign in |
| Published images | The `MEDIA` bucket, public |
| Draft images and files, the media Bin | The `DRAFTS` bucket, private (`media-bin/` for the Bin) |
| Worker secrets: session key, token key, GitHub App client secret and private key | Worker secrets (`.dev.vars` locally) |
| Edit locks | A Durable Object |
| Data in the browser | IndexedDB content cache, session storage, the service worker cache |

## Attackers

- An anonymous visitor on the internet.
- Another website open in the same browser: CSRF, framing, cross-origin reads.
- A GitHub user without write access to the site repository.
- A signed-in writer sending requests the app wouldn't send: other paths and keys, other people's locks.
- A malicious file or Markdown in the repository, or in an upload.
- Someone using the device after logout.
- A compromised dependency or GitHub Action.

## Trust boundaries

```text
 Browser (web app, service worker)
    │  HTTPS: session cookie, X-Alasin + Origin on changes
    ▼
 Worker ──── OAuth, REST and GraphQL with the user's token ───▶ GitHub
    │   └─── App JWT and installation token (nightly cleanup,
    │        team membership) ──────────────────────────────────▶ GitHub
    ├──▶ R2: MEDIA (public), DRAFTS (private)
    └──▶ KV (sessions, tokens), Durable Object (edit locks)

 Operator's machine ── setup, deploy, secrets ──▶ Cloudflare, GitHub
 CI ── deploy token in protected environments ──▶ Cloudflare
```

Everything that crosses into the Worker is checked there: the browser is never trusted to enforce a rule, and the app's own checks only make the interface friendlier.

## Rules

Each row is a rule as Alasin implements it, its ASVS 5.0 requirements and the tests that cover it (files under [`test/`](https://github.com/alasin-app/alasin/tree/dev/test), given by file because test names change; in each file, the `describe` blocks name the rule they cover).

### Sign-in and access

| Rule | ASVS 5.0 | Tests |
| --- | --- | --- |
| GitHub App OAuth with PKCE (S256) and a random, single-use `state` bound to a browser cookie | V10.1.2, V10.2.1, V11.5.1 | `worker/auth.test.ts` |
| Only people with write access to the site repository (or, with `[github] team`, members of that team) sign in; checked at login and about hourly; access lost ends the session; a team that can't be checked lets nobody in | V8.1.1, V8.2.1, V7.4.2, V16.5.3 | `worker/auth.test.ts`, `worker/access.test.ts`, `worker/team.test.ts`, `worker/sites.test.ts` |
| Login and callback are rate-limited per client IP | V2.4.1 | `worker/auth.test.ts`, `worker/security.test.ts` |
| After sign-in, the app opens only a path of its own (never another site, the sign-in or the API) | V3.7.2 | `shared/list-params.test.ts` |
| Sign-ins, refused sign-ins and logouts are logged with the GitHub user ID | V16.3.1 | `worker/security.test.ts` |

### Sessions and tokens

| Rule | ASVS 5.0 | Tests |
| --- | --- | --- |
| `__Host-` cookie, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, encrypted, referring to a server-side record in KV under a new random 256-bit ID at each login | V3.3.1, V3.3.2, V3.3.3, V3.3.4, V7.2.1, V7.2.2, V7.2.3, V7.2.4 | `worker/auth.test.ts` |
| Idle and absolute timeouts (by default 7 and 30 days, see [Configuration](Configuration.md)); logout ends the session server-side and revokes the GitHub token | V7.1.1, V7.3.1, V7.3.2, V7.4.1 | `worker/auth.test.ts` |
| Logout tells the browser to clear its caches and storage (`Clear-Site-Data`) | V14.3.1 | `worker/security.test.ts` |
| GitHub tokens only in KV, AES-GCM encrypted, never sent to the browser or logged; refreshed before expiry, session ended if refresh fails | V10.1.1, V11.3.2, V11.3.3, V14.2.4 | `worker/auth.test.ts`, `worker/crypto.test.ts`, `worker/security.test.ts` |

### API and access control

| Rule | ASVS 5.0 | Tests |
| --- | --- | --- |
| Every `/api` route needs a session; only login, callback and static files are public | V8.2.1, V8.3.1 | "requires a session" tests in `worker/content`, `site`, `users`, `media-bin`, `drafts`; lock routes in `worker/security.test.ts` |
| Repository, branch and buckets come only from server configuration; each site only under `/api/sites/<id>/`, with its own repository and buckets | V8.3.1, V8.4.1, V2.2.2 | `worker/sites.test.ts` |
| Edit locks: keys from validated paths or draft IDs; only the holder renews or releases; another user gets read-only; lock IDs are never listed; a lock never replaces the checks below | V2.3.4, V8.2.2 | `worker/locks.test.ts`, `worker/security.test.ts`, lock refusals in `drafts`, `lifecycle`, `bin`, `edit-published`, `categories` |
| A new unsaved change can't take a draft's ID, and a binned draft's ID is never published | V8.2.2, V2.3.3 | `worker/pending.test.ts` |

### Input, paths and keys

| Rule | ASVS 5.0 | Tests |
| --- | --- | --- |
| Bodies validated against schemas, with size limits (413) | V2.2.1, V5.2.1, V15.2.2 | `worker/drafts.test.ts`, `worker/media.test.ts` |
| Client paths normalised, no `..` or absolute paths, only inside the configured content folders and extensions; moves check source and destination | V5.3.2, V8.2.2 | `worker/drafts`, `edit-published`, `lifecycle`, `bin`, `categories`, `content` tests |
| R2 keys: draft keys from a validated draft ID and a server-made name; library listing only under the browse prefixes; media Bin keys validated | V5.3.2, V8.2.2 | `worker/media.test.ts`, `worker/library.test.ts`, `worker/media-bin.test.ts` |
| Avatar proxy: numeric IDs only, fixed upstream, size and type limits | V1.3.6 | `worker/http.test.ts` |

### Browser

| Rule | ASVS 5.0 | Tests |
| --- | --- | --- |
| State-changing requests need `X-Alasin: 1`, a matching `Origin` and a JSON body (uploads: the file), checked before authentication; other hostnames get a redirect or 421; the app has a hostname of its own, apart from the site and its images | V3.5.1, V3.5.3, V3.5.4 | `worker/http.test.ts` |
| CSP (`script-src 'self' 'wasm-unsafe-eval'`, a per-page style nonce, no inline scripts, `frame-ancestors 'none'`), HSTS, `nosniff`, Referrer-Policy, Permissions-Policy, COOP, CORP and `X-Frame-Options` on every response, including static files and redirects | V3.4.1, V3.4.3, V3.4.4, V3.4.5, V3.4.6 | `worker/http.test.ts`, `worker/sites.test.ts` |
| Markdown is never turned into HTML in the app: text reaches the page only through Preact and CodeMirror; HTML strings are refused by lint | V3.2.2, V1.3.5 | ESLint (`no-restricted-syntax` in [`eslint.config.js`](https://github.com/alasin-app/alasin/blob/dev/eslint.config.js)) |
| Stored files are served with a type from their extension, `nosniff`, and a sandboxing CSP (SVG and other images; PDF without the sandbox, which browsers won't show); a PDF's file name, made by the server, is sent cleaned in `Content-Disposition` | V3.2.1, V4.1.1, V5.4.1, V5.4.2, V1.3.4 (in part: see *Known limits*) | `worker/content.test.ts`, `worker/media.test.ts`, `worker/media-bin.test.ts` |
| API responses are sent with `no-store`; the service worker caches only build files, icons and the app shell, and API and sign-in requests never pass through it | V14.3.2 | `worker/http.test.ts`, `shared/service-worker.test.ts` |

### Uploads

| Rule | ASVS 5.0 | Tests |
| --- | --- | --- |
| Only the configured image types (and PDF when `[files]` allows it); magic bytes must match; SVG and HTML refused; size limit (types and limits in [Configuration](Configuration.md)); the server sets type and name | V5.1.1, V5.2.1, V5.2.2, V5.3.1 | `worker/media.test.ts`, `shared/file-types.test.ts` |
| No location published: the browser re-encodes photos and strips GIF metadata; the Worker refuses GPS in EXIF or XMP, and metadata it can't read | V16.5.3 | `worker/media.test.ts`, `shared/image-files.test.ts` |
| Uploads and commits are rate-limited per user | V2.4.1, V15.2.2 | `worker/security.test.ts` |

### Data safety

| Rule | ASVS 5.0 | Tests |
| --- | --- | --- |
| `MEDIA` is never overwritten (a taken name gets `-2`, writes are conditional) | V2.3.3, V8.2.2 | `worker/publish.test.ts`, `worker/media-bin.test.ts` |
| An image leaves `MEDIA` only through the media Bin, and only if the repository doesn't use it; it's deleted only on *Delete permanently* or *Empty Bin* | V2.3.3, V8.2.2 | `worker/media-bin.test.ts` |
| Deleting a draft and the nightly cleanup never touch `MEDIA` | V8.2.2 | `worker/bin.test.ts`, `worker/cleanup.test.ts`, `worker/security.test.ts` |
| Repository files are deleted only from the Bin folder; one commit per action; every commit carries the last known blob SHA (conflicts refused) | V2.3.3, V2.3.4 | `worker/bin.test.ts`, `worker/drafts.test.ts`, `worker/edit-published.test.ts`, `worker/publish.test.ts` |

### Secrets, logging and supply chain

| Rule | ASVS 5.0 | Tests |
| --- | --- | --- |
| Secrets only as Worker secrets (`.dev.vars` locally), never in configuration or the repository; rotation reminders ([Housekeeping](Housekeeping.md#rotating-secrets)) | V13.3.1, V13.3.2, V11.1.1 | `shared/housekeeping.test.ts` (reminders); storage is by design of `npm run setup` |
| Unexpected errors answer with a generic message; the details go only to the log | V16.5.1 | `worker/security.test.ts` |
| Logs hold request IDs, routes, status codes and GitHub user IDs; tokens and JWTs are redacted | V16.2.5, V16.4.1 | `worker/crypto.test.ts` |
| Production deploys only an existing release tag | — | CI (`deploy.yml`) |
| Release tags after 1.18.1 are signed with gitsign by the release workflow on `main`, and checked before they're pushed; a production deploy from CI verifies the signature with its own gitsign before anything from the tag runs, and deploys the verified commit | V15.2.1 | CI (`release-please.yml`, `deploy.yml`) |
| Dependencies pinned with a lockfile; install scripts only for reviewed versions; Actions pinned to commits; least-privilege workflow permissions; CodeQL, Dependabot and `npm audit` | V15.2.1 | CI (`ci.yml`) |

## Known limits and accepted risks

- **Access is re-checked about hourly**, not on every request. Someone removed on GitHub keeps access for up to an hour.
- **WebAssembly compiling is allowed** (`'wasm-unsafe-eval'`) for the bundled WebP encoder, which iOS browsers need. Scripts still come only from the app itself.
- **SVG files are sandboxed, not sanitised** (V1.3.4 asks for either). They're served with a policy that blocks scripts, and the app shows them only as images, where scripts don't run; but they aren't cleaned.
- **The browser keeps a copy of the site's content** (IndexedDB) so the app opens quickly; V14.3.3 allows only session tokens there. It holds no tokens or keys, and logout clears it.
- **Rate limits are approximate**: Cloudflare's limiter counts per location, so they slow abuse rather than set an exact cap.
- **No SBOM and no written fix time frames** (V15.1.1, V15.1.2). Dependencies are few and audited in CI; see [Security Practices](Security-Practices.md).

## How to use it

- **A pull request that changes a rule** updates its row here in the same pull request, with the test that covers it.
- **The security review** before merging checks a change against this page: a new route, key, file type or secret needs a row.
- **A missing protection** (not just a missing test) is reported privately as in [SECURITY.md](https://github.com/alasin-app/alasin/blob/main/SECURITY.md), never on this page or in a public issue.
