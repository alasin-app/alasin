// SPDX-License-Identifier: MIT
//
// wiki/ as the repository's GitHub wiki: which files are pages, and their text
// as the wiki needs it (see CONTRIBUTING.md, Documentation).

/** A file of wiki/ that is a wiki page (Home.md, _Sidebar.md, Users-and-Access.md, What's-New.md …). */
export const isPage = (name: string) => /^[A-Za-z0-9_][A-Za-z0-9_'-]*\.md$/.test(name);

/**
 * A page's text for the wiki: links to other pages drop their `.md`
 * (`[Updating](Updating.md#x)` → `[Updating](Updating#x)`), since the wiki
 * addresses pages by name. Images in `wiki/images/` (`![…](images/x.svg)`)
 * aren't copied to the wiki, so with `imageBase` (the address of `wiki/` at the
 * published commit) they point there instead. Links with a path or an address,
 * and code, stay.
 */
export function wikiText(text: string, imageBase?: string): string {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) => {
      if (i % 2) return part;
      const linked = part.replace(/\]\(([A-Za-z0-9_][A-Za-z0-9_'-]*)\.md(#[^)\s]*)?\)/g, (_, page: string, anchor = "") => `](${page}${anchor})`);
      return imageBase ? linked.replace(/(!\[[^\]]*\])\((images\/[^)\s]+)\)/g, (_, alt: string, path: string) => `${alt}(${imageBase}/${path})`) : linked;
    })
    .join("");
}

/** The web address of a GitHub repository from its remote (`https://github.com/o/r.git` or `git@github.com:o/r.git`). */
export function githubWebUrl(remote: string): string {
  const m = /github\.com[:/]([^/]+)\/(.+?)(?:\.git)?\/?$/.exec(remote.trim());
  if (!m) throw new Error(`Not a GitHub remote: ${remote}`);
  return `https://github.com/${m[1]}/${m[2]}`;
}
