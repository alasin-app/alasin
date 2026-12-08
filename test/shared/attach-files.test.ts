// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { fileLinkText, withoutLink } from "../../src/web/lib/file-links";

describe("attaching files in the editor", () => {
  it("links a file with its name without the extension", () => {
    expect(fileLinkText("Slides 2026.pdf")).toBe("Slides 2026");
    expect(fileLinkText("C:\\Users\\a\\report.final.pdf")).toBe("report.final");
    expect(fileLinkText("[draft] notes.pdf")).toBe("\\[draft\\] notes");
    expect(fileLinkText(".pdf")).toBe(".pdf");
    expect(fileLinkText("")).toBe("file");
  });

  it("takes out only the removed upload's link, keeping its text", () => {
    const text = "See [the \\[old\\] slides](alasin-upload:abc) and [other](alasin-upload:abcd).";
    expect(withoutLink(text, "alasin-upload:abc")).toBe("See the \\[old\\] slides and [other](alasin-upload:abcd).");
    expect(withoutLink("[x](alasin-upload:zzz)", "alasin-upload:abc")).toBe("[x](alasin-upload:zzz)");
  });
});
