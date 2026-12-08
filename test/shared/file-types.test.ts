// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { configSchema } from "../../src/shared/config/schema";
import { FILE_TYPES, isFileExtension, sniffFileType } from "../../src/shared/file-types";

const bytes = (s: string) => new TextEncoder().encode(s);

describe("attached file types", () => {
  it("recognises a PDF by its content only", () => {
    expect(sniffFileType(bytes("%PDF-1.4\n"))).toBe("application/pdf");
    expect(sniffFileType(bytes("%PDF"))).toBeNull();
    expect(sniffFileType(bytes(" %PDF-1.4"))).toBeNull();
    expect(sniffFileType(bytes("<html>%PDF-1.4"))).toBeNull();
    expect(sniffFileType(bytes("<svg xmlns=\"http://www.w3.org/2000/svg\"/>"))).toBeNull();
    expect(sniffFileType(new Uint8Array())).toBeNull();
  });

  it("tells file extensions from image ones", () => {
    expect(isFileExtension("pdf")).toBe(true);
    expect(isFileExtension("jpg")).toBe(false);
    expect(isFileExtension("html")).toBe(false);
  });

  it("are the only types [files] accepted_types allows", () => {
    expect(configSchema.shape.files.unwrap().shape.accepted_types.unwrap().element.options).toEqual(FILE_TYPES);
  });
});
