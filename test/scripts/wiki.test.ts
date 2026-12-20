// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { githubWebUrl, isPage, wikiText } from "../../scripts/lib/wiki";

describe("isPage", () => {
  it("takes Markdown pages, the sidebar and the footer", () => {
    expect(["Home.md", "Users-and-Access.md", "_Sidebar.md", "_Footer.md", "What's-New.md"].every(isPage)).toBe(true);
  });

  it("leaves out everything else", () => {
    expect([".markdownlint.yaml", "notes.txt", "sub/Page.md", ".hidden.md"].some(isPage)).toBe(false);
  });
});

describe("wikiText", () => {
  it("drops .md from links to other pages, keeping anchors", () => {
    expect(wikiText("See [Updating](Updating.md) and [step 3](New-Site.md#3-create-the-token).")).toBe("See [Updating](Updating) and [step 3](New-Site#3-create-the-token).");
    expect(wikiText("[What's New](What's-New.md#190)")).toBe("[What's New](What's-New#190)");
  });

  it("keeps addresses, paths and same-page anchors", () => {
    const text = "[a](https://github.com/o/r/blob/main/CONTRIBUTING.md) [b](../README.md) [c](#rotating-secrets) [d](docs/Page.md)";
    expect(wikiText(text)).toBe(text);
  });

  it("leaves code alone", () => {
    const text = "Write `[Updating](Updating.md)` like this:\n\n```md\n[Home](Home.md)\n```\n\nThen [Home](Home.md).";
    expect(wikiText(text)).toBe("Write `[Updating](Updating.md)` like this:\n\n```md\n[Home](Home.md)\n```\n\nThen [Home](Home).");
  });

  it("points images in images/ at the published commit, only when given where", () => {
    const text = "![A diagram](images/architecture.svg) and [a link](images/architecture.svg)";
    expect(wikiText(text, "https://github.com/o/r/raw/abc123/wiki")).toBe("![A diagram](https://github.com/o/r/raw/abc123/wiki/images/architecture.svg) and [a link](images/architecture.svg)");
    expect(wikiText(text)).toBe(text);
    expect(wikiText("`![x](images/a.svg)`", "https://x")).toBe("`![x](images/a.svg)`");
  });
});

describe("githubWebUrl", () => {
  it("reads HTTPS and SSH remotes", () => {
    expect(githubWebUrl("https://github.com/o/r.git")).toBe("https://github.com/o/r");
    expect(githubWebUrl("https://github.com/o/r")).toBe("https://github.com/o/r");
    expect(githubWebUrl("git@github.com:o/r.git\n")).toBe("https://github.com/o/r");
  });

  it("refuses anything else", () => {
    expect(() => githubWebUrl("https://example.com/o/r.git")).toThrow();
  });
});
