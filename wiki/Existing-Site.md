For a Hugo site that's already in a GitHub repository, built and deployed by Cloudflare, with its images in an R2 bucket. Alasin is set up for your existing repository and media bucket.

Do [Before You Start](Before-You-Start.md) first. Expect about 20 minutes.

## 1. Note what setup will ask for

1. **The site repository:** its `owner/name`, and the branch the live site is built from (usually `main`). Keep it **private**: Alasin commits drafts to its `drafts/` folder. Exclude the drafts, archive and Bin folders from the site's builds (**Workers & Pages → your site → Settings → Build → Build watch paths → Exclude paths**: `drafts/*`, `archive/*` and `bin/*`, or the folders set in `[drafts]`, `[archive]` and `[bin]`): saving a draft, or changes to a published post or page, then doesn't rebuild the site, and it's built once when they're published.
2. **The site's public address** for that branch.
3. **Your media bucket** (Cloudflare dashboard → **R2 → Overview**): its **name**, its **jurisdiction** (shown on the bucket's page, e.g. *EU*), and its **public custom domain** (the bucket's **Settings → Custom Domains**, e.g. `https://media.example.com/`). Alasin adds photos to this bucket and never overwrites anything; a photo is removed only when someone deletes an unused one in *Media*.
4. **An address for the app:** a hostname on a zone in the same Cloudflare account (e.g. `alasin.example.com`; setup adds it as the Worker's custom domain and Wrangler creates its DNS record), or to start with the Worker's `workers.dev` address (`https://<worker>.<your subdomain>.workers.dev`; your subdomain is under **Workers & Pages → Overview**).
5. **Who runs setup:** the repository's owner (for an organisation's repository, an owner of the organisation), since setup creates a GitHub App and installs it on the repository.

## 2. Check your existing posts

Alasin keeps your files exactly as they are, except where you edit them. Check it first, with a checkout of the site repository:

```sh
npm run roundtrip -- ../my-site                 # content directory "content"
npm run roundtrip -- ../my-site site/content    # or another one
```

It opens every Markdown file with the editor's own code and saves it unchanged, in memory only. Any file that doesn't come back byte for byte is listed; please report those as [issues](https://github.com/alasin-app/alasin/issues).

Posts and pages kept as page bundles (a folder with the text in `index.md` and other files next to it) are edited like any other. Images the bundle refers to by a path of their own are shown in the editor but never changed: one next to `index.md` named in a shortcode's `src` (e.g. `{{< figure src="map.svg" >}}`) or as the cover, and one in another page's bundle by its content path (e.g. `image: "/pages/guide/logo.png"`).

Files such as PDF documents can be attached to posts and pages once `[files] accepted_types = ["application/pdf"]` is set. Writers then get *Attach file*. It uploads the file with the draft and inserts a link, `[slides](/img/files/2026/10/slides.pdf)`, and publishing copies the file to the media bucket under `[files] path_pattern`, as with images. Links use `[media] content_prefix`. With a prefix such as `/img/`, the site needs a link render hook that maps it to the media domain, as its image hook does, for example in `layouts/_default/_markup/render-link.html`:

```go-html-template
{{- $u := .Destination -}}
{{- if hasPrefix $u "/img/" -}}
  {{- $u = printf "%s/%s" (strings.TrimSuffix "/" site.Params.imagesBaseURL) (strings.TrimPrefix "/img/" $u) -}}
{{- end -}}
<a href="{{ $u | safeURL }}"{{ with .Title }} title="{{ . }}"{{ end }}>{{ .Text | safeHTML }}</a>
```

If the theme has a link render hook of its own, change that one instead of replacing it. Files the site already keeps in the bucket stay as they are.

*Media* then has *Photos* and *Files*. *Files* lists every file of an accepted type under the folder `[files] path_pattern` starts with (`files/` by default), including files put there before, and shows which ones posts and pages link to. One linked from nothing can be moved to the Bin. Only the site's content is searched for links: a file linked only from a menu, a template or another site shows as orphaned, so check before deleting one. Files elsewhere in the bucket are not listed.

Pages in folders under `pages_dir` (a page with its subpages, e.g. `event2026.md` or `event2026/event2026.md`, and `event2026/schedule.md`) are edited like any other. To let writers create a page under another page and move pages between parents, set `page_filename = "{parent}/{slug}.md"` (and, if the site keeps `url` fields, `page_url = "/{parent}/{slug}/"`): pages then have an *Under* choice. A page's subpages go in the folder named after it; a page bundle (`index.md`) can't have any, since Hugo treats the other files in its folder as its resources.

A page keeps what is under it. When its address changes, or it is moved under another page, its folder moves with it in the same commit: the subpages, a bundle's files, and the drafts that are to go under it. The page, and each page under it whose `url` follows `page_url`, gets its new address and keeps the old one in `aliases`, so links to it still work; a `url` written by hand stays as it is. A page without a `slug` field keeps its file name when only its date changes. A page with pages under it can't be unpublished, archived or deleted until they are moved or deleted. The Pages list shows pages as a tree: a page's subpages under it, and a draft under the page it is to go under.

The site menu can follow the page tree too. Set `page_menu = "main"` (the menu's name in the theme) and Alasin keeps an entry for every published page in its front matter, under the nearest page above it:

```yaml
menus:
  main:
    identifier: "p_event2026__schedule"
    parent: "p_event2026"
    weight: 40
```

The entry is written when a page is published or saved, and renamed when a page or the page above it moves. Writers can leave a page out with *Show in menu*; the pages under it are left out with it. The rest of an entry (`name`, `weight`, `pre`) and the other menus stay as they are. The theme has to show nested menus (Blowfish, the theme of sites made with `create-site`, does; PaperMod doesn't). Before turning it on:

- Remove a `cascade` in `pages_dir/_index.md` that adds the pages to the same menu, and `[[menus.main]]` entries in the site configuration for pages that now get their own.
- Give the existing pages their entries from a checkout of the site, check the result with `git diff` and commit it:

  ```sh
  npm run menu-entries -- --config ../my-site/alasin.toml ~/src/my-site          # lists what would change
  npm run menu-entries -- --config ../my-site/alasin.toml ~/src/my-site --write  # changes the files
  ```

Without `page_menu`, Alasin never writes menus: a menu kept in the site configuration, or by hand in front matter, stays as it is.

**A site that already has a page tree in another shape.** A site converted from another system often shows a page's parent only in its address (`guides-printer.md` at `/guides/printer/`), and keeps its menu in the site configuration. Before turning on `{parent}` and `page_menu`, in a checkout of the site:

1. **Move the pages into folders.** Move each page into the folder of the page above it, named after its slug (`guides/printer.md`; with `git mv`, so its history follows). A page keeps its address if it has a `url` field, or if the site's permalinks don't use the folder (e.g. `pages = "/:slug/"`); otherwise give it a `url` first.
2. **Bundles with pages under them.** A page bundle (`guides/index.md`) can't have pages under it. Make it `guides/guides.md` with its files next to it: they are still published at the same address, but Hugo no longer treats them as the page's resources, so a shortcode that reads them with `.Page.Resources.Get` needs a fallback, such as reading the file from the page's folder with `os.ReadFile`.
3. **Carry the menu over.** Give each page that is in the menu a `menus.main` with its entry's `weight` and, if it differs from the page's title, its `name`. Give each page that isn't in the menu `menuHidden: true`. Then run `npm run menu-entries` (above): it adds the identifiers and parents and keeps the rest. Keep in the configuration only the entries that aren't pages, such as the home page and links to other sites; one whose `parent` names a page uses the page's new identifier (`p_` and its folder, e.g. `p_guides`). With `page_menu`, the menu follows the page tree: if the menu put a page under a heading it isn't under, either keep the menu in the configuration (no `page_menu`) or move the page to match the menu.
4. **Check.** Build the site before and after into two folders and compare them (`diff -r`). Every page, file and alias should be where it was, and the menu the same; only IDs Hugo derives from a file's path (e.g. of galleries) may differ.

Commit and push the moved pages to the branch Alasin uses first, then deploy Alasin with the new configuration. If `page_menu` were on while the configuration still lists the pages, Alasin would give them entries of their own as well, and they would show twice in the menu.

## 3. Run setup

Keep each site's configuration in its own folder (see [Configuration Files](Configuration-Files.md)); name it after the site repository:

```sh
npm run setup -- --site my-site
```

It creates `deployments/my-site/alasin.toml` and `wrangler.toml` and asks for the values from step 1, then:

- creates the private **drafts bucket** for photos of unpublished drafts (suggested: your media bucket's name + `-drafts`; every deployment needs its own), in the media bucket's jurisdiction, and the KV namespace for sessions;
- shows the deployment (*Is this right?*: Worker, app address, branch);
- asks *Also allow logins from local development?*: **N**;
- creates the **GitHub App** for signing in. Your browser opens: click **Continue to GitHub**, then **Create GitHub App**; on the install page, choose **Only select repositories**, pick the site repository, **Install**, and press Enter in the terminal (it keeps checking for a few seconds, since GitHub can be slow to show a new app);
- stores the app's credentials and new encryption keys as Worker secrets;
- asks *Write … .dev.vars for local development?*: **N**.

It's safe to run again: finished steps are skipped. If the GitHub App can't be created this way, see [Creating the GitHub App by hand](#creating-the-github-app-by-hand).

Your site's own settings, such as its folders, image sizes and gallery shortcode, are in `alasin.toml`: see [Configuration](Configuration.md).

## 4. Deploy and sign in

```sh
npm run deploy -- --site my-site
```

Open the app's address, sign in with GitHub, and check that your name and avatar appear in the account sheet (tap your avatar).

Optionally, give the GitHub App a logo: on its settings page, **Display information → Upload a logo**, with [`icons/alasin-logo-512.png`](https://github.com/alasin-app/alasin/blob/main/icons/alasin-logo-512.png).

Then invite your authors ([Users and Access](Users-and-Access.md)), and if your posts don't have an `author_id` yet, see [Authors](Authors.md).

## Creating the GitHub App by hand

Alasin signs users in with a **GitHub App** installed only on the site repository. Setup normally creates it; if it can't, create it under **Settings → Developer settings → GitHub Apps → New GitHub App** (for an organisation: the organisation's **Settings → Developer settings**):

- **GitHub App name:** anything unique, e.g. "Alasin my-site".
- **Homepage URL:** the app's address, e.g. `https://alasin.example.com`.
- **Callback URL:** `https://<app hostname>/auth/callback`, exactly matching `[app] url` in `alasin.toml`.
- **Expire user authorization tokens:** on. **Request user authorization (OAuth) during installation:** off.
- **Webhook:** uncheck **Active**.
- **Repository permissions:** **Contents: Read and write**, **Metadata: Read-only**. Nothing else.
- **Where can this GitHub App be installed?** **Any account**. With *Only on this account*, everyone except the app's owner gets a 404 page instead of signing in. That's safe: Alasin lets in only people with write access to the site repository, and the app reaches only the repositories it's installed on.

Then:

1. **Install App** → **Only select repositories** → the site repository → **Install**.
2. On the app's page, note the **App ID** and **Client ID**, click **Generate a new client secret**, and under **Private keys** click **Generate a private key** (a `.pem` file downloads).
3. Run `npm run setup -- --site my-site` and answer **no** when it offers to create the app. It asks for these values, converts the key and stores everything as Worker secrets. Secrets never go in TOML files or git.
