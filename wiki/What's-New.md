The new and improved features in each Alasin release, newest first. To get them on your site, see [Updating](Updating.md); for every change in detail, including upgrade steps, see the [release notes](https://github.com/alasin-app/alasin/releases).

## 1.19.0 (20 December 2026)

- **Signed releases.** Each new release tag is signed, so you can check that the version you're about to deploy really is an Alasin release. *Updating* shows the one command to run.

## 1.18.1 (20 December 2026)

- **Locations stay private in GIFs too.** An animated GIF keeps its animation but loses its metadata when it's added, so a location saved in it by a photo editor never reaches the site.

## 1.18.0 (20 December 2026)

- **Access through a GitHub team.** When the site's repository belongs to an organisation, you can name a team whose members may use the site, and nobody else. Manage editors by adding and removing them in the team on GitHub; *Users* shows the team's members and links to the team.
- **Saving no longer rebuilds new sites.** Sites made with `create-site` are built only when something is published, not on every save of a draft or a change. For a site made earlier, run `create-site` again for it once.

## 1.17.0 (19 December 2026)

- **Republishing a page whose parent page is gone.** An archived page whose parent page no longer exists isn't republished on its own any more. Its preview explains why and offers *Republish as draft*, so you can choose another page to put it under.
- **Save changes without publishing them.** Saving a published post or page keeps your changes aside, marked *Changed, not published*, while the site keeps showing the published version. Publish them, or discard them, when you're ready.
- **Publish everything in one go.** A *Publish* button in the lists shows the saved changes and the drafts marked *Ready to publish*. Choose which ones go out, and they're published together, with one build of the site.
- **Draft pages under draft pages.** A draft page can go under another draft page, and the drafts show as a tree in *Pages*. Publishing the top page can publish the pages under it too, all at once, so the site is built only once.
- **New post and New page buttons in the lists.** *Posts* has a *New post* button and *Pages* a *New page* button, so a new one can be started from the list you're in.

## 1.16.0 (19 December 2026)

- **Edit tables right in the table.** Tap a cell to type in it. A table toolbar appears for adding, moving and deleting rows and columns and for setting alignment.
- **Archived posts and pages open as a preview.** Tap one under *Archived* to read it, then republish it or move it to the Bin from there.

## 1.15.0 (19 December 2026)

- **Tables.** Tables in your posts and pages now show as tables while you write. Tap a cell to change its text, add, move or remove rows and columns, or set how a column is aligned. The new table button in the toolbar adds a table.

## 1.14.0 (8 December 2026)

- **Files in Media.** *Media* shows attached files on their own, apart from the photos, with which ones posts and pages link to. Files nothing links to can be moved to the Bin and recovered from there.
- **Attach PDF files.** With attaching files turned on for a site, the editor has an *Attach file* button: the PDF is uploaded with the post or page, linked in the text, and published to the site's media next to the photos.

## 1.13.0 (8 December 2026)

- **One build per publish.** Publishing a draft with changes not saved yet no longer saves it first, so the site is built once, not twice.
- **A new look for new sites.** Sites made with `create-site` get the Blowfish theme. Its menu opens to show the pages under a page, on a phone too. It also has light and dark modes, and search. Existing sites keep their theme.
- **The menu follows the pages.** On sites that turn it on, every page gets its place in the site's menu, under the page it's under. *Show in menu* leaves a page, and the pages under it, out of the menu.
- **Pages as a tree.** *Pages* shows the pages under a page below it, and a draft below the page it's going under.
- **Pages under pages.** On sites that turn it on, a page can be put under another page, and moved under a different one. A page takes the pages under it along when its address changes or it moves, and old links to them keep working.

## 1.12.2 (4 December 2026)

- **Newly created sites install a safer Hugo installer.** The site skeleton no longer pulls in a `tar` version with known security issues. Existing sites can add `"overrides": { "tar": "^8.1.2" }` to their `package.json`.

## 1.12.0 (1 November 2026)

- **Page bundle images in the editor.** Drawings and pictures kept next to a post's text in its folder, or in another page's folder, now show in the editor (and as the cover), while staying exactly as they are.
- **Oldest posts first.** *Posts* can be listed from the oldest, as well as from the newest.
- **Share a list.** The filters, search and order of *Posts* and *Pages* are kept in the address, so a list can be bookmarked or shared with another writer, who sees the same list, even after signing in first. The share button sends it from a phone.

## 1.11.0 (22 October 2026)

- **Several sites in one app.** One Alasin can serve several Hugo sites: sign in once, choose a site, and switch between sites from your account. Each site keeps its own repository, photos and settings, and people see only the sites they can write for.

![Switching sites in the account sheet](https://img.alasin.app/2026/10/22/sites-desktop-light.jpg "Switching sites in the account sheet")

## 1.9.0 (21 October 2026)

- **Alasin's website at hand.** A link to alasin.app, next to the version in the sidebar, leads to what's new, the features and how to get started.

## 1.7.0 (20 October 2026)

- **Rename and move categories.** Give a category a new name or address, or put it under another category. Every post and page that uses it follows along, and old links to the category keep working.
- **A test site for trying Alasin.** A ready-made site full of sample posts, pages and photos, on its own web address, that's updated automatically with every change to Alasin, so new versions can be tried before they're released.

![Rename or move: a category's name, address and the category it's under](https://img.alasin.app/2026/10/21/category-rename-desktop-light.jpg "Rename or move: a category's name, address and the category it's under")

## 1.6.0 (20 October 2026)

- **Start a new site with one command.** `create-site` makes everything a new site needs: the site itself, its storage for photos, its publishing and Alasin, ready to sign in.
- **A sample site to practise on**, with posts, pages, photos and drafts, which can be put back to its starting point at any time.
- **New documentation**, step by step, for setting up and looking after a site.

![Home on the sample site: your drafts and the latest posts](https://img.alasin.app/2026/10/21/home-desktop-light.jpg "Home on the sample site: your drafts and the latest posts")

## 1.5.0 (18 October 2026)

- **New people show up at once.** Someone who has just accepted an invitation to the site appears in *Users* right away.
- **Profile pictures update within minutes** when someone changes theirs on GitHub, instead of up to two days later.

![Users: everyone who can sign in, with their access](https://img.alasin.app/2026/10/21/users-desktop-light.jpg "Users: everyone who can sign in, with their access")

## 1.4.1 (18 October 2026)

- **Photos in use are recognised everywhere** in the site's content, so a photo used on a page isn't offered for deletion.

![Media: every photo, and which posts use it](https://img.alasin.app/2026/10/21/media-desktop-light.jpg "Media: every photo, and which posts use it")

## 1.4.0 (18 October 2026)

- **Delete unused photos.** Photos that nothing uses any more can be deleted in *Media*. They go to the Bin first, so they can still be recovered.

![An orphaned photo selected in Media, to move to the Bin](https://img.alasin.app/2026/10/21/media-delete-desktop-light.jpg "An orphaned photo selected in Media, to move to the Bin")

![Deleted photos in the Bin, until it's emptied](https://img.alasin.app/2026/10/21/bin-desktop-light.jpg "Deleted photos in the Bin, until it's emptied")

## 1.3.0 (17 October 2026)

- **Safer editing together.** When two people have the same post open, Alasin makes sure one can't overwrite the other's changes.

![Someone else is editing this post: it's open read-only, with Take over editing](https://img.alasin.app/2026/10/21/editing-desktop-light.jpg "Someone else is editing this post: it's open read-only, with Take over editing")

## 1.2.0 (17 October 2026)

- **Invite and remove people** from the *Users* section, which takes you straight to the right place on GitHub.

![Users, with Invite on GitHub and Remove](https://img.alasin.app/2026/10/21/users-desktop-light.jpg "Users, with Invite on GitHub and Remove")

## 1.1.0 (17 October 2026)

- **Tidier addresses for new sites:** posts are kept in year folders and get dated addresses.
- **Your device's drafts stay yours:** other people's saved drafts no longer appear under *Only on this device*.

## 1.0.0 (17 October 2026)

The first stable release. Write and publish posts and pages for your Hugo site from an iPhone, iPad or any browser:

- **Writing:** an editor that formats as you type, with photos, galleries and videos; drafts saved as you go.
- **Photos:** resized on your device, with location data removed, and stored on your site's own storage.
- **Publishing:** publish, unpublish, archive, and delete into a Bin you can recover from.
- **Organising:** categories (also nested), tags, and a media library.
- **People:** everyone who can write to the site's repository can sign in with GitHub, and every post shows who wrote it.
- **In English and Finnish**, in light and dark mode.

![The editor: text formatted as you type, a photo and a gallery](https://img.alasin.app/2026/10/21/editor-desktop-light.jpg "The editor: text formatted as you type, a photo and a gallery")
