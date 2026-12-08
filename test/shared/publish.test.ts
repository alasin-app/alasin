import { describe, expect, it } from "vitest";
import { parseConfig } from "../../src/shared/config/schema";
import { contentPath, contentUrl, draftImageRefs, draftInfo, mediaKey, parseDay, publishedText } from "../../src/shared/publish";
import { testConfig } from "../fixtures";

const ID = "01JA2B3C4D5E6F7G8H9JKMNPQR";

describe("publish helpers", () => {
  it("finds each draft image once", () => {
    const text = `![](/api/draft-media/${ID}/a.jpg)\n![](/api/draft-media/${ID}/a.jpg)\nimage: "/api/draft-media/${ID}/b-2.png"`;
    expect(draftImageRefs(text)).toEqual([
      { draftId: ID, file: "a.jpg" },
      { draftId: ID, file: "b-2.png" },
    ]);
    expect(draftImageRefs("/api/draft-media/not-a-ulid/a.jpg")).toEqual([]);
  });

  it("finds attached files in links, but not unknown or runnable types", () => {
    expect(draftImageRefs(`[Slides](/api/draft-media/${ID}/slides.pdf) <a href="/api/draft-media/${ID}/x.html">x</a>`)).toEqual([
      { draftId: ID, file: "slides.pdf" },
    ]);
  });

  it("builds media keys and content paths from the configured patterns", () => {
    const day = parseDay("2026-10-05T23:00:00Z")!;
    expect(mediaKey("{yyyy}/{mm}/{dd}/{name}.{ext}", day, "photo", "jpg")).toBe("2026/10/05/photo.jpg");
    const config = parseConfig({ ...testConfig, site: { ...testConfig.site, post_filename: "{yyyy}/{slug}.md" } });
    expect(contentPath(config, "post", "trip", day)).toBe("content/posts/2026/trip.md");
    expect(contentPath(config, "page", "about", day)).toBe("content/pages/about.md");
    expect(parseDay("2026-02-31")).toBeNull();
    expect(parseDay("2026-13-45")).toBeNull();
  });

  it("puts a page under its parent with {parent}", () => {
    const day = parseDay("2026-10-05")!;
    const config = parseConfig({ ...testConfig, site: { ...testConfig.site, page_filename: "{parent}/{slug}.md" } });
    expect(contentPath(config, "page", "schedule", day, "event2026")).toBe("content/pages/event2026/schedule.md");
    expect(contentPath(config, "page", "event2027", day)).toBe("content/pages/event2027.md");
    expect(contentUrl("/{parent}/{slug}/", "schedule", day, "event2026")).toBe("/event2026/schedule/");
    expect(contentUrl("/{parent}/{slug}/", "about", day)).toBe("/about/");
  });

  it("reads a draft's parent, and removes it on publishing", () => {
    const text = `---\ntitle: "Schedule"\ndraftParent: "event2026/"\ndraftId: "${ID}"\n---\n\nText.\n`;
    expect(draftInfo(text)!.parent).toBe("event2026");
    expect(draftInfo(`---\ntitle: "T"\n---\n`)!.parent).toBe("");
    expect(draftInfo(`---\ntitle: "T"\ndraftParent: "../x"\n---\n`)!.parent).toBeNull();
    expect(publishedText(text, new Map())).toBe(`---\ntitle: "Schedule"\n---\n\nText.\n`);
  });

  it("takes the slug from the draft, or makes one from the title", () => {
    expect(draftInfo(`---\ntitle: "Hei"\nslug: "own"\n---\n`)!.slug).toBe("own");
    expect(draftInfo(`---\ntitle: "Kesä ja Öljy"\nslug: ""\n---\n`)!.slug).toBe("kesa-ja-oljy");
    expect(draftInfo(`---\ntitle: ""\n---\n`)!.slug).toBe("");
  });

  it("writes the published file with public URLs, without the draft key and draftId", () => {
    const text = `---\ntitle: "T"\ndraft: true\nweight: 3\ndraftId: "${ID}"\n---\n\n![](/api/draft-media/${ID}/a.jpg)\n`;
    const out = publishedText(text, new Map([[`${ID}/a.jpg`, "/img/2026/10/05/a.jpg"]]));
    expect(out).toBe(`---\ntitle: "T"\nweight: 3\n---\n\n![](/img/2026/10/05/a.jpg)\n`);
  });

  it("keeps TOML front matter TOML", () => {
    const text = `+++\ntitle = "T"\ndraft = true\ndraftId = "${ID}"\n+++\n\nBody\n`;
    expect(publishedText(text, new Map())).toBe(`+++\ntitle = "T"\n+++\n\nBody\n`);
  });
});
