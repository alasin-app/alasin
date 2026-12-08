# Site

A [Hugo](https://gohugo.io/) site written with [Alasin](https://github.com/alasin-app/alasin) and served by a Cloudflare Worker.

## Layout

| Path | What it is |
| --- | --- |
| `content/posts/`, `content/pages/` | Posts and pages. Alasin writes them; they can be edited by hand too. Each page keeps its entry in the main menu in its front matter (`menus`), nested by parent page; Alasin writes it. |
| `drafts/`, `archive/`, `bin/` | Alasin's drafts, archived and deleted items. Outside `content/`, so Hugo never builds them. |
| `layouts/`, `assets/css/custom.css` | Alasin's pieces on top of the theme: the gallery shortcode and its CSS, the image render hook (`/img/…` → the media bucket's URL), the author from the `author` field, and the cover from the `image` field (`partials/hero/basic.html` and `partials/article-link/simple.html` are the theme's own, with one line changed: compare them with the theme's when updating it). |
| `hugo.toml` | Site settings. `[params.alasin]` must match `[media]` in Alasin's `alasin.toml`. |
| `go.mod`, `go.sum` | The theme, [Blowfish](https://blowfish.page/) ([source](https://github.com/nunocoracao/blowfish)), as a Hugo module. Its options are in `[params]` in `hugo.toml`; see its documentation. |
| `package.json` | Hugo itself, installed by `hugo-bin` and pinned so every build uses the same version. |
| `wrangler.jsonc`, `scripts/build.sh` | The Worker and its build. Cloudflare Workers Builds builds `main` for production and other branches as previews. |

## Working locally

Install [Node.js](https://nodejs.org/) and [Go](https://go.dev/dl/) (Hugo uses Go to fetch the theme), then:

```sh
npm install
npm run dev      # http://localhost:1313
```

## Updating

- **Theme:** `npx hugo mod get -u github.com/nunocoracao/blowfish/v2`, then commit `go.mod` and `go.sum`. Blowfish names the Hugo versions it was tested with, and a newer Hugo gets a warning that it "is not compatible": the site still builds.
- **Hugo:** each `hugo-bin` version installs one Hugo version (`npx hugo version` shows it). Change `hugo-bin` in `package.json`, run `npm install`, and commit `package-lock.json`.
