// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { newDraft, parseDraft, prepareSave, serializeDraft } from "../../src/web/lib/draft-model";
import type { SiteSettings } from "../../src/web/lib/site-types";

const site = { coverField: "image", frontMatterFormat: "yaml", authorField: "author", authorIdField: "author_id", author: "Octo", login: "octo", users: [] } as unknown as SiteSettings;
const ID = "01JA2B3C4D5E6F7G8H9JKMNPQR";

describe("draft model", () => {
  it("writes an unchanged draft back byte for byte, whatever its style", () => {
    const texts = [
      `---\ntitle:   'Single quotes'   # a comment\ndraftId: ${ID}\ncategories:\n  - a\n  - b\n---\nNo blank line after front matter.\n\n\n`,
      `+++\ntitle = "TOML"\ndraftId = "${ID}"\n+++\n\nBody\n`,
      `---\ntitle: "x"\ndraftId: "${ID}"\n---\n\nNo trailing newline`,
    ];
    for (const text of texts) {
      const doc = parseDraft(text, site)!;
      const out = serializeDraft(doc, site);
      expect(out.replace(/\n$/, "")).toBe(text.replace(/\n$/, ""));
    }
  });

  it("rewrites front matter only when a form field changes, keeping unknown fields", () => {
    const text = `---\ntitle: 'Old'\ncustom: 1\ndraftId: "${ID}"\n---\n\nBody\n`;
    const doc = parseDraft(text, site)!;
    expect(serializeDraft({ ...doc, form: { ...doc.form, body: "New body\n" } }, site)).toBe(
      `---\ntitle: 'Old'\ncustom: 1\ndraftId: "${ID}"\n---\n\nNew body\n`,
    );
    const changed = serializeDraft({ ...doc, form: { ...doc.form, title: "New" } }, site);
    expect(changed).toContain('title: "New"');
    expect(changed).toContain("custom: 1");
    expect(changed).toContain(`draftId: "${ID}"`);
  });

  it("keeps a draft page's parent in the draft only", () => {
    const doc = newDraft(ID, site, new Date("2026-10-15T11:05:30Z"));
    doc.form.parent = "event2026";
    const out = serializeDraft(doc, site);
    expect(out).toContain('draftParent: "event2026"');
    expect(parseDraft(out, site)!.form.parent).toBe("event2026");
    // Back to the top level: the key goes.
    const again = parseDraft(out, site)!;
    expect(serializeDraft({ ...again, form: { ...again.form, parent: "" } }, site)).not.toContain("draftParent");
    // A published file never gets one.
    const published = parseDraft(`---\ntitle: "P"\n---\n\nText\n`, site)!;
    expect(serializeDraft({ ...published, form: { ...published.form, title: "Q", parent: "event2026" } }, site, { draft: false })).not.toContain("draftParent");
  });

  it("writes menuHidden only when the page is left out of the menu, and only when it changes", () => {
    const text = `---\ntitle: "P"\ndraftId: "${ID}"\n---\n\nBody\n`;
    const doc = parseDraft(text, site)!;
    expect(doc.form.menuHidden).toBe(false);
    const hidden = serializeDraft({ ...doc, form: { ...doc.form, menuHidden: true } }, site);
    expect(hidden).toContain("menuHidden: true");
    expect(parseDraft(hidden, site)!.form.menuHidden).toBe(true);
    const back = parseDraft(hidden, site)!;
    expect(serializeDraft({ ...back, form: { ...back.form, menuHidden: false } }, site)).not.toContain("menuHidden");
    // Another field changing leaves it out: sites without page_menu never get it.
    expect(serializeDraft({ ...doc, form: { ...doc.form, title: "Q" } }, site)).not.toContain("menuHidden");
  });

  it("writes draftReady on a draft marked ready to publish, never on a published file", () => {
    const doc = parseDraft(`---\ntitle: "P"\ndraftId: "${ID}"\n---\n\nBody\n`, site)!;
    expect(doc.form.ready).toBe(false);
    const ready = serializeDraft({ ...doc, form: { ...doc.form, ready: true } }, site);
    expect(ready).toContain("draftReady: true");
    expect(parseDraft(ready, site)!.form.ready).toBe(true);
    const published = parseDraft(`---\ntitle: "P"\n---\n\nText\n`, site)!;
    expect(serializeDraft({ ...published, form: { ...published.form, ready: true } }, site, { draft: false })).not.toContain("draftReady");
  });

  it("creates new drafts with a UTC date and the author, without a draft key (the folder makes it a draft)", () => {
    const doc = newDraft(ID, site, new Date("2026-10-15T11:05:30Z"));
    doc.form.title = "Hello";
    doc.form.body = "Text";
    const out = serializeDraft(doc, site);
    expect(out).toBe(`---\ntitle: "Hello"\ndate: 2026-10-15T11:05:30Z\nslug: ""\nauthor: "Octo"\nauthor_id: "octo"\ndraftId: "${ID}"\n---\n\nText\n`);
  });

  it("changes only the author line when the author changes, and removes an empty one", () => {
    const text = `---\ntitle: "Post"\ndraft: true\nauthor: "Octo"\ndraftId: "${ID}"\n---\n\nBody\n`;
    const doc = parseDraft(text, site)!;
    expect(doc.form.author).toBe("Octo");
    expect(serializeDraft({ ...doc, form: { ...doc.form, author: "Mona Lisa" } }, site)).toBe(
      `---\ntitle: "Post"\nauthor: "Mona Lisa"\ndraftId: "${ID}"\n---\n\nBody\n`,
    );
    expect(serializeDraft({ ...doc, form: { ...doc.form, author: " " } }, site)).not.toContain("author");
  });

  it("uses the configured field names", () => {
    const named = { ...site, authorField: "writer", authorIdField: "github" } as SiteSettings;
    const doc = parseDraft(`---\ntitle: "Post"\nwriter: "Octo"\ngithub: "octocat"\ndraftId: "${ID}"\n---\n\nBody\n`, named)!;
    expect(doc.form).toMatchObject({ author: "Octo", authorId: "octocat" });
  });

  it("removes an old draft: true when the front matter is rewritten, and keeps the file as it was otherwise", () => {
    const text = `---\ntitle: "Old"\ndraft: true\ndraftId: "${ID}"\n---\n\nBody\n`;
    const doc = parseDraft(text, site)!;
    expect(serializeDraft(doc, site)).toBe(text);
    expect(serializeDraft({ ...doc, form: { ...doc.form, title: "New" } }, site)).toBe(`---\ntitle: "New"\ndraftId: "${ID}"\n---\n\nBody\n`);
  });

  describe("author_id", () => {
    const withId = {
      ...site,
      authorIdField: "author_id",
      login: "octocat",
      users: [{ login: "octocat", id: 1, name: "Octo Cat" }],
    } as unknown as SiteSettings;

    it("gives a new draft the user's name and GitHub login", () => {
      const doc = newDraft(ID, withId, new Date("2026-10-15T11:05:30Z"));
      expect(doc.form).toMatchObject({ author: "Octo", authorId: "octocat" });
      doc.form.title = "Hello";
      expect(serializeDraft(doc, withId)).toContain(`author: "Octo"\nauthor_id: "octocat"\ndraftId: "${ID}"`);
    });

    it("reads author_id, and changes only its line when another author is chosen", () => {
      const text = `---\ntitle: "Post"\ndraft: true\nauthor: "Octo Cat"\nauthor_id: "octocat"\ndraftId: "${ID}"\n---\n\nBody\n`;
      const doc = parseDraft(text, withId)!;
      expect(doc.form.authorId).toBe("octocat");
      expect(serializeDraft({ ...doc, form: { ...doc.form, author: "Guest", authorId: "" } }, withId)).toBe(
        `---\ntitle: "Post"\nauthor: "Guest"\ndraftId: "${ID}"\n---\n\nBody\n`,
      );
    });

    it("writes the user's current name to author on saving, so the file keeps the last known name", () => {
      const text = `---\ntitle: "Post"\ndraft: true\nauthor: "Old Name"\nauthor_id: "octocat"\ndraftId: "${ID}"\n---\n\nBody\n`;
      const saved = prepareSave(parseDraft(text, withId)!, withId, { rich: true, saved: text });
      expect(saved.author).toBe("Octo Cat");
      expect(saved.content).toBe(text.replace("Old Name", "Octo Cat").replace("draft: true\n", ""));
      // Someone who is no longer a user: their name is kept.
      const former = text.replace('author_id: "octocat"', 'author_id: "former"');
      expect(prepareSave(parseDraft(former, withId)!, withId, { rich: true, saved: former }).content).toBe(former);
    });
  });
});
