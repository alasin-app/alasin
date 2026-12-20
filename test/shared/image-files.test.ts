// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { exifHasGps, findExif, gifBlocks, hasGpsLocation, sniffImageType, stripGifMetadata } from "../../src/shared/image-files";
import { gif, jpeg, png, svg, tiff, webp, xmpPacket } from "../images";

describe("image file checks", () => {
  it("recognises images by content", () => {
    expect(sniffImageType(jpeg())).toBe("image/jpeg");
    expect(sniffImageType(png())).toBe("image/png");
    expect(sniffImageType(webp())).toBe("image/webp");
    expect(sniffImageType(gif())).toBe("image/gif");
    expect(sniffImageType(svg())).toBeNull();
    expect(sniffImageType(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });

  it("finds GPS data in JPEG, PNG and WebP EXIF", () => {
    expect(hasGpsLocation(jpeg({ gps: true }), "image/jpeg")).toBe(true);
    expect(hasGpsLocation(png({ gps: true }), "image/png")).toBe(true);
    expect(hasGpsLocation(webp({ gps: true }), "image/webp")).toBe(true);
    expect(hasGpsLocation(webp({ gps: true, exifPrefix: true }), "image/webp")).toBe(true);
    expect(hasGpsLocation(jpeg({ gps: true, bigEndian: true }), "image/jpeg")).toBe(true);
  });

  it("accepts EXIF without GPS", () => {
    expect(hasGpsLocation(jpeg({ exif: true }), "image/jpeg")).toBe(false);
    expect(findExif(jpeg({ exif: true }), "image/jpeg")).not.toBeNull();
    expect(hasGpsLocation(jpeg(), "image/jpeg")).toBe(false);
    expect(hasGpsLocation(png(), "image/png")).toBe(false);
  });

  it("treats malformed EXIF as possibly containing GPS", () => {
    expect(exifHasGps(new TextEncoder().encode("XX*\0garbage"))).toBe(true);
    const loop = tiff({ gps: false });
    new DataView(loop.buffer).setUint32(8 + 2 + 12, 8, true); // next-IFD pointer back to itself
    expect(exifHasGps(loop)).toBe(true);
  });

  it("finds GPS data in every EXIF segment of a JPEG, not only the first (#546)", () => {
    expect(hasGpsLocation(jpeg({ exif: true, secondExifGps: true }), "image/jpeg")).toBe(true);
  });

  it("finds GPS data in XMP, in every image type (#546)", () => {
    const gps = xmpPacket(true);
    expect(hasGpsLocation(jpeg({ xmp: gps }), "image/jpeg")).toBe(true);
    expect(hasGpsLocation(jpeg({ xmpExtension: gps }), "image/jpeg")).toBe(true);
    expect(hasGpsLocation(png({ xmp: gps }), "image/png")).toBe(true);
    expect(hasGpsLocation(png({ xmp: gps, xmpChunk: "tEXt" }), "image/png")).toBe(true);
    expect(hasGpsLocation(webp({ xmp: gps }), "image/webp")).toBe(true);
    expect(hasGpsLocation(gif({ loop: true, xmp: gps }), "image/gif")).toBe(true);
  });

  it("accepts XMP without a location", () => {
    const plain = xmpPacket(false);
    expect(hasGpsLocation(jpeg({ exif: true, xmp: plain }), "image/jpeg")).toBe(false);
    expect(hasGpsLocation(png({ xmp: plain }), "image/png")).toBe(false);
    expect(hasGpsLocation(webp({ xmp: plain }), "image/webp")).toBe(false);
    expect(hasGpsLocation(gif({ loop: true, comment: "hi", xmp: plain }), "image/gif")).toBe(false);
    expect(hasGpsLocation(gif(), "image/gif")).toBe(false);
  });

  it("treats metadata it can't read as possibly holding a location", () => {
    expect(hasGpsLocation(png({ xmp: "compressed", compressedXmp: true }), "image/png")).toBe(true);
    expect(hasGpsLocation(png({ rawProfile: "Raw profile type exif" }), "image/png")).toBe(true);
    // A GIF that ends before its trailer.
    expect(hasGpsLocation(gif().subarray(0, 30), "image/gif")).toBe(true);
  });

  it("removes a GIF's comments and XMP, keeping its frames and looping (#546)", () => {
    const original = gif({ loop: true, comment: "where", xmp: xmpPacket(true) });
    const stripped = stripGifMetadata(original)!;
    expect(stripped).toEqual(gif({ loop: true }));
    expect(hasGpsLocation(stripped, "image/gif")).toBe(false);
    expect(gifBlocks(stripped)!.map((b) => b.app ?? b.label)).toEqual(["NETSCAPE2.0", 0xf9, 0x2c]);
    // One without metadata stays the same, and one that can't be read is refused.
    expect(stripGifMetadata(gif())).toEqual(gif());
    expect(stripGifMetadata(gif().subarray(0, 30))).toBeNull();
  });
});
