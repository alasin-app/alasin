import { describe, expect, it } from "vitest";
import { contentRoot } from "../../src/shared/content-root";
import { buildIndex, changedPaths, imagesIn, INDEX_VERSION, itemFromFile, mediaUsage, pendingPaths, plainText, reusable, settingsKey } from "../../src/web/lib/content-index";
import { publishables } from "../../src/web/lib/publishables";

const folders = { content: "content", posts: "content/posts", pages: "content/pages", drafts: "drafts", archive: "archive", bin: "bin" };
const site = { folders, authorField: "author", authorIdField: "author_id", media: { publicUrl: "https://media.example.com/", contentPrefix: "/img/", browse: [""], byMonth: true } };

const file = (name: string, text: string, oid = "a".repeat(40)) => ({ name, type: "blob", object: { oid, text, isBinary: false, isTruncated: false } });
const dir = (name: string, entries: unknown[]) => ({ name, type: "tree", object: { entries } });
const post = (title: string, extra = "") => `---\ntitle: "${title}"\ndate: 2025-06-15T10:00:00+03:00\ncategories: ["travel"]\ntags: [a, b]\nauthor: "Jane"\n${extra}---\n\nHello **world** with a [link](https://x) and ![alt text](/img/a.jpg).\n\n{{< youtube abc >}}\n`;

const response = {
  data: {
    repository: {
      ref: { target: { oid: "c".repeat(40) } },
      posts: { entries: [file("_index.md", "---\ntitle: Posts\n---\n"), dir("2025", [file("trip.md", post("Trip")), dir("bundle", [file("index.md", post("Bundle")), file("photo.jpg", "x")])]), file("hidden.md", post("Hidden", "draft: true\n"))] },
      pages: { entries: [file("about.md", "---\ntitle: About\n---\nAbout us.\n")] },
      drafts: { entries: [dir("posts", [file("01JA2B3C4D5E6F7G8H9JKMNPQR.md", post("New one", 'draftId: "01JA2B3C4D5E6F7G8H9JKMNPQR"\n'))])] },
      archive: { entries: [dir("content", [dir("posts", [dir("2020", [file("old.md", post("Old"))])])])] },
      bin: { entries: [dir("drafts", [dir("posts", [file("01JA2B3C4D5E6F7G8H9JKMNPQS.md", post("Deleted draft"))])]), dir("content", [dir("pages", [file("gone.md", "---\ntitle: Gone\n---\n")])])] },
    },
  },
};

describe("content index", () => {
  const index = buildIndex(response, site);
  const byTitle = (t: string) => index.items.find((i) => i.title === t)!;

  it("lists posts and pages with their state from where they are", () => {
    expect(index.commit).toBe("c".repeat(40));
    expect(index.items.map((i) => [i.title, i.kind, i.state])).toEqual([
      ["Trip", "post", "published"],
      ["Bundle", "post", "published"],
      // The draft key means nothing to Alasin: only the drafts folder makes a draft.
      ["Hidden", "post", "published"],
      ["About", "page", "published"],
      ["New one", "post", "draft"],
      ["Old", "post", "archived"],
      ["Deleted draft", "post", "bin"],
      ["Gone", "page", "bin"],
    ]);
  });

  it("keeps paths, front matter fields and where Bin items came from", () => {
    expect(byTitle("Trip")).toMatchObject({ path: "content/posts/2025/trip.md", categories: ["travel"], tags: ["a", "b"], date: "2025-06-15T10:00:00+03:00", author: "Jane" });
    expect(byTitle("Trip").time).toBe(Date.parse("2025-06-15T07:00:00Z"));
    expect(byTitle("New one").draftId).toBe("01JA2B3C4D5E6F7G8H9JKMNPQR");
    expect(byTitle("Old").path).toBe("archive/content/posts/2020/old.md");
    expect(byTitle("Deleted draft").origin).toEqual({ path: "drafts/posts/01JA2B3C4D5E6F7G8H9JKMNPQS.md", state: "draft" });
    expect(byTitle("Gone").origin).toEqual({ path: "content/pages/gone.md", state: "published" });
  });

  it("makes searchable plain text", () => {
    expect(byTitle("Trip").text).toBe("Hello world with a link and alt text.");
    expect(plainText("## Heading\n\n> quote\n- item\n<b>bold</b>\n```\ncode\n```\n")).toBe("Heading quote item bold");
  });

  it("reports GitHub errors", () => {
    expect(() => buildIndex({ errors: [{ message: "Bad credentials" }] }, site)).toThrow("Bad credentials");
  });

  it("works out which files to read again after changes", () => {
    const files = [
      { filename: "content/posts/a.md", status: "modified" },
      { filename: "content/posts/b.md", status: "removed" },
      { filename: "archive/content/posts/c.md", status: "renamed", previous_filename: "content/posts/c.md" },
      { filename: "static/x.jpg", status: "added" },
      { filename: "README.md", status: "modified" },
    ];
    expect(changedPaths(files, folders)).toEqual({
      remove: ["content/posts/b.md", "content/posts/c.md"],
      read: ["content/posts/a.md", "archive/content/posts/c.md"],
    });
  });
});


describe("valueCounts", () => {
  it("counts each value once per item, most used first", async () => {
    const { valueCounts } = await import("../../src/web/lib/content-index");
    const items = [{ tags: ["a", "b", "a"] }, { tags: ["b"] }, { tags: [] }] as unknown as Parameters<typeof valueCounts>[0];
    expect(valueCounts(items, (i) => i.tags)).toEqual([
      { value: "b", count: 2 },
      { value: "a", count: 1 },
    ]);
  });
});

describe("media usage", () => {
  it("finds the images a file refers to, by content prefix or public URL", () => {
    const text = `---\nimage: /img/2026/10/01/cover.jpg\n---\n![](/img/2026/10/02/a%C3%A4.jpg) <img src="https://media.example.com/2025/01/01/b-960.webp">\n{{< figure src="/img/2026/10/03/c.PNG" >}} /img/notes.txt /other/x.jpg`;
    expect(imagesIn(text, site)).toEqual(["2026/10/01/cover.jpg", "2026/10/02/aä.jpg", "2025/01/01/b-960.webp", "2026/10/03/c.PNG"]);
  });

  it("counts an image as used through its variants and from any file, section pages included", () => {
    const index = buildIndex(
      {
        data: {
          repository: {
            ref: { target: { oid: "c".repeat(40) } },
            posts: { entries: [file("_index.md", "![](/img/2026/01/01/section.jpg)"), file("p.md", "---\ntitle: P\n---\n![](/img/2026/01/01/b-480.webp) /img/2026/01/01/route-66.jpg")] },
            pages: { entries: [] },
            drafts: null,
            archive: null,
            bin: null,
          },
        },
      },
      site,
    );
    const used = mediaUsage(index);
    expect(["section.jpg", "b.jpg", "route-66.jpg", "route.jpg", "orphan.jpg"].map((n) => used(`2026/01/01/${n}`))).toEqual([true, true, true, true, false]);
  });

  it("finds attached files in links, HTML and shortcodes, and counts only the file itself", () => {
    const text = `[Slides](/img/files/2026/10/slides.pdf "Slides") <a href="https://media.example.com/files/2026/10/Programme.PDF">P</a> {{< button href="/img/files/2025/x.pdf?dl=1" >}}`;
    expect(imagesIn(text, site)).toEqual(["files/2026/10/slides.pdf", "files/2026/10/Programme.PDF", "files/2025/x.pdf"]);
    const index = buildIndex(
      {
        data: {
          repository: {
            ref: { target: { oid: "c".repeat(40) } },
            posts: { entries: [file("p.md", "---\ntitle: P\n---\n[R](/img/files/2026/10/report-2024.pdf) ![](/img/files/2026/10/photo.jpg)")] },
            pages: { entries: [] },
            drafts: null,
            archive: null,
            bin: null,
          },
        },
      },
      site,
    );
    const used = mediaUsage(index);
    // report.pdf isn't a variant of anything, and photo.pdf isn't photo.jpg: both are orphaned.
    expect(["report-2024.pdf", "report.pdf", "photo.pdf", "photo.jpg"].map((n) => used(`files/2026/10/${n}`))).toEqual([true, false, false, true]);
  });
});

describe("content folder", () => {
  it("is the deepest folder holding posts and pages", () => {
    expect(contentRoot("content/posts", "content/pages")).toBe("content");
    expect(contentRoot("site/content/blog/posts", "site/content/pages")).toBe("site/content");
    expect(contentRoot("content", "content/pages")).toBe("content");
    expect(contentRoot("posts", "pages")).toBe("");
    expect(contentRoot("content/posts", "contents/pages")).toBe("");
  });

  it("brings changes to the home page and other sections into the index", () => {
    const changed = changedPaths(
      [
        { filename: "content/_index.md", status: "modified" },
        { filename: "content/projects/x/index.md", status: "added" },
        { filename: "static/a.md", status: "added" },
      ],
      folders,
    );
    expect(changed.read.sort()).toEqual(["content/_index.md", "content/projects/x/index.md"]);
  });
});

describe("stored index", () => {
  it("is read again when the settings it was read with change", () => {
    const index = { version: INDEX_VERSION, commit: "abc", items: [], settings: settingsKey(site) };
    expect(reusable(index, site)).toBe(true);
    expect(reusable(index, { ...site, authorField: "writer" })).toBe(false);
    expect(reusable({ ...index, settings: undefined }, site)).toBe(false);
    expect(reusable({ ...index, version: INDEX_VERSION - 1 }, site)).toBe(false);
    expect(reusable(undefined, site)).toBe(false);
  });
});

describe("authors in the index", () => {
  it("keeps author_id next to the author text", () => {
    const text = `---\ntitle: "T"\nauthor: "Jane"\nauthor_id: "jane-doe"\n---\n\nBody\n`;
    expect(itemFromFile("content/posts/t.md", "s", text, site)).toMatchObject({ author: "Jane", authorId: "jane-doe" });
    expect(itemFromFile("content/posts/t.md", "s", text.replace('author_id: "jane-doe"\n', ""), site)).not.toHaveProperty("authorId");
  });

  it("keeps the page a draft is to go under", () => {
    const text = `---\ntitle: "Food"\ndraftParent: "event2026"\n---\n`;
    expect(itemFromFile("drafts/pages/01JABCDEFGHJKMNPQRSTVWXYZ0.md", "s", text, site)).toMatchObject({ draftParent: "event2026" });
    expect(itemFromFile("drafts/posts/01JABCDEFGHJKMNPQRSTVWXYZ0.md", "s", text, site)).not.toHaveProperty("draftParent");
  });
});

describe("pending changes and the Publish sheet", () => {
  const ids = ["01JABCDEFGHJKMNPQRSTVWXYZ0", "01JABCDEFGHJKMNPQRSTVWXYZ1", "01JABCDEFGHJKMNPQRSTVWXYZ2", "01JABCDEFGHJKMNPQRSTVWXYZ3"] as const;
  const items = [
    itemFromFile("content/posts/trip.md", "s0", `---\ntitle: "Trip"\n---\n`, site)!,
    itemFromFile(`drafts/posts/${ids[0]}.md`, "s1", `---\ntitle: "Trip"\ndraftId: "${ids[0]}"\ndraftOf: "content/posts/trip.md"\ndraftBase: "${"a".repeat(40)}"\n---\n`, site)!,
    itemFromFile(`drafts/pages/${ids[1]}.md`, "s2", `---\ntitle: "Event"\ndraftId: "${ids[1]}"\ndraftReady: true\n---\n`, site)!,
    itemFromFile(`drafts/pages/${ids[2]}.md`, "s3", `---\ntitle: "Venue"\ndraftId: "${ids[2]}"\ndraftParent: "draft:${ids[1]}"\n---\n`, site)!,
    itemFromFile(`drafts/posts/${ids[3]}.md`, "s4", `---\ntitle: "Idea"\ndraftId: "${ids[3]}"\n---\n`, site)!,
  ];

  it("reads a draft with draftOf as a pending change of that file", () => {
    expect(items[1]).toMatchObject({ state: "pending", draftOf: "content/posts/trip.md" });
    expect(pendingPaths(items)).toEqual(new Set(["content/posts/trip.md"]));
  });

  it("offers pending changes checked, drafts only when ready, a draft page with the pages under it", () => {
    expect(publishables(items).map((p) => [p.kind, p.item.title, p.under, p.checked])).toEqual([
      ["change", "Trip", 0, true],
      ["draft", "Event", 1, true],
      ["draft", "Idea", 0, false],
    ]);
  });
});
