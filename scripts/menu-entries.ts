// SPDX-License-Identifier: MIT
//
// npm run menu-entries -- --config <alasin.toml> [--env <name>] [--site <id>] <site checkout> [--write]
//
// Gives every page of a site its entry in `[site] page_menu`, nested by parent
// page, as Alasin keeps them when it saves a page (src/shared/page-menu.ts).
// Run it once when turning `page_menu` on, so pages Alasin hasn't saved yet
// aren't left out of the menu or flat at its top level.
//
// Works on a local checkout of the site repository: without --write it only
// lists what would change; with --write it changes the files, to be checked
// (git diff) and committed by hand. Nothing is sent anywhere.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseFields, splitFrontMatter } from "../src/shared/frontmatter";
import { isMenuHidden, menuChanges, menuIdentifier, type MenuPages } from "../src/shared/page-menu";
import { pageHome } from "../src/shared/page-parent";
import { withFields } from "../src/shared/publish";
import { displayPath, loadDeployment } from "./lib/config";

function usage(message: string): never {
  console.error(`${message}\nUsage: npm run menu-entries -- --config <alasin.toml> [--env <name>] [--site <id>] <site checkout> [--write]`);
  process.exit(2);
}

const args = process.argv.slice(2).filter((a) => a !== "--");
const option = (name: string) => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith("--")) usage(`${name} needs a value.`);
  args.splice(i, 2);
  return v;
};
const configPath = option("--config") ?? usage("Give the deployment's alasin.toml with --config.");
const env = option("--env");
const siteId = option("--site");
const write = args.includes("--write");
const [checkout] = args.filter((a) => a !== "--write");
if (!checkout) usage("Give the path of the site's checkout.");

const deployment = loadDeployment(configPath, env);
const site = siteId ? deployment.sites.find((s) => s.id === siteId) : deployment.sites.length === 1 ? deployment.sites[0] : undefined;
if (!site) usage(siteId ? `${displayPath(configPath)} has no site ${siteId}.` : `${displayPath(configPath)} has several sites: choose one with --site.`);
const config = site.config;
const menu = config.site.page_menu;
if (!menu) usage(`[site] page_menu isn't set for this site: there are no menu entries to write.`);

const pagesRoot = join(checkout, config.site.pages_dir);
if (!existsSync(pagesRoot)) usage(`No ${config.site.pages_dir} in ${checkout}.`);

// Every page below pages_dir: Markdown files, not section pages (_index.md) or a bundle's other files.
const files: string[] = [];
const walk = (dir: string) => {
  const names = readdirSync(dir);
  const bundle = dir !== pagesRoot && names.includes("index.md");
  for (const name of names) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!bundle) walk(path);
    } else if (name.endsWith(".md") && name !== "_index.md" && (!bundle || name === "index.md")) files.push(path);
  }
};
walk(pagesRoot);

const fieldsOf = (text: string) => {
  const split = splitFrontMatter(text);
  return split ? parseFields(split.format, split.raw) : null;
};
const pages: MenuPages = new Map();
const texts = new Map<string, string>();
const byIdentifier = new Map<string, string[]>();
for (const file of files) {
  const rel = relative(pagesRoot, file).split("\\").join("/");
  const text = readFileSync(file, "utf8");
  const fields = fieldsOf(text);
  if (!fields) {
    console.warn(`skipped (no front matter): ${config.site.pages_dir}/${rel}`);
    continue;
  }
  texts.set(rel, text);
  pages.set(pageHome(rel), isMenuHidden(fields));
  const id = menuIdentifier(pageHome(rel));
  byIdentifier.set(id, [...(byIdentifier.get(id) ?? []), rel]);
}

let changed = 0;
for (const [rel, text] of [...texts].sort(([a], [b]) => a.localeCompare(b))) {
  const changes = menuChanges(config, rel, fieldsOf(text)!, pages);
  if (!changes.length) continue;
  changed++;
  const entry = (changes[0]![1] as Record<string, Record<string, unknown>>)[menu];
  console.log(`${config.site.pages_dir}/${rel}: ${entry ? `${entry.identifier}${entry.parent ? ` under ${entry.parent}` : ""}` : "left out"}`);
  if (write) writeFileSync(join(pagesRoot, rel), withFields(text, changes));
}

// What else decides the menu.
for (const [id, rels] of byIdentifier) if (rels.length > 1) console.warn(`warning: ${rels.join(" and ")} get the same identifier ${id}: rename one of their folders.`);
const sectionPage = join(pagesRoot, "_index.md");
if (existsSync(sectionPage) && /cascade[\s\S]*menus?\s*[:=]/.test(readFileSync(sectionPage, "utf8"))) {
  console.warn(`warning: ${config.site.pages_dir}/_index.md cascades a menu to the pages. Remove that, or pages without their own entry are still added to the menu.`);
}
for (const conf of ["hugo.toml", "config.toml", "config/_default/menus.toml", "config/_default/hugo.toml"]) {
  const path = join(checkout, conf);
  if (existsSync(path) && new RegExp(`\\[\\[(?:menus?\\.)?${menu}\\]\\]`).test(readFileSync(path, "utf8"))) {
    console.warn(`note: ${conf} also defines ${menu} entries; they show next to the pages' own (fine for e.g. Posts and Tags, not for the same pages twice).`);
  }
}

console.log(`${changed} of ${texts.size} pages ${write ? "updated" : "would change"}${write || !changed ? "." : ". Run again with --write to change them."}`);
