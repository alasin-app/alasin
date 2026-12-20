// SPDX-License-Identifier: MIT
//
// Recognises image files by their content (never by name or declared type) and
// finds location metadata: GPS in EXIF (JPEG, PNG, WebP) and in XMP (all four
// types, GIF included, #546). Used by the Worker to validate uploads and by the
// browser's image pipeline, which also removes a GIF's metadata blocks.

export type ImageType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/** The image type the bytes actually contain, or null (SVG and anything else). */
export function sniffImageType(b: Uint8Array): ImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "image/webp";
  if (b.length >= 6 && (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a")) return "image/gif";
  return null;
}

/** The TIFF-structured EXIF block of an image, or null if it has none. */
export function findExif(b: Uint8Array, type: ImageType): Uint8Array | null {
  if (type === "image/jpeg") {
    let i = 2;
    while (i + 4 <= b.length && b[i] === 0xff) {
      const marker = b[i + 1]!;
      if (marker === 0xd9 || marker === 0xda) break; // end of image / start of scan
      const length = (b[i + 2]! << 8) | b[i + 3]!;
      if (length < 2) break;
      if (marker === 0xe1 && ascii(b, i + 4, 6) === "Exif\0\0") return b.subarray(i + 10, i + 2 + length);
      i += 2 + length;
    }
    return null;
  }
  if (type === "image/png") {
    let i = 8;
    while (i + 12 <= b.length) {
      const length = ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
      const name = ascii(b, i + 4, 4);
      if (name === "eXIf") return b.subarray(i + 8, i + 8 + length);
      if (name === "IEND") break;
      i += 12 + length;
    }
    return null;
  }
  if (type === "image/webp") {
    let i = 12;
    while (i + 8 <= b.length) {
      const name = ascii(b, i, 4);
      const length = (b[i + 4]! | (b[i + 5]! << 8) | (b[i + 6]! << 16) | (b[i + 7]! << 24)) >>> 0;
      if (name === "EXIF") {
        const data = b.subarray(i + 8, i + 8 + length);
        // Some writers keep the JPEG-style "Exif\0\0" prefix.
        return ascii(data, 0, 6) === "Exif\0\0" ? data.subarray(6) : data;
      }
      i += 8 + length + (length % 2);
    }
    return null;
  }
  return null;
}

const GPS_IFD_POINTER = 0x8825;

/** True if a TIFF/EXIF block points to GPS data. Malformed blocks count as containing GPS (fail closed). */
export function exifHasGps(tiff: Uint8Array): boolean {
  if (tiff.length < 8) return false;
  const order = ascii(tiff, 0, 2);
  if (order !== "II" && order !== "MM") return true;
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const le = order === "II";
  if (view.getUint16(2, le) !== 42) return true;
  let ifd = view.getUint32(4, le);
  const seen = new Set<number>();
  // IFD0 and any following IFDs (e.g. the thumbnail's).
  while (ifd !== 0) {
    if (seen.has(ifd) || ifd + 2 > tiff.length) return true;
    seen.add(ifd);
    const count = view.getUint16(ifd, le);
    if (ifd + 2 + count * 12 + 4 > tiff.length) return true;
    for (let e = 0; e < count; e++) {
      if (view.getUint16(ifd + 2 + e * 12, le) === GPS_IFD_POINTER) return true;
    }
    ifd = view.getUint32(ifd + 2 + count * 12, le);
  }
  return false;
}

const XMP_JPEG = "http://ns.adobe.com/xap/1.0/\0";
const XMP_JPEG_EXTENSION = "http://ns.adobe.com/xmp/extension/\0";
const XMP_KEYWORD = "XML:com.adobe.xmp";
/** PNG text keywords that can carry EXIF or XMP (ImageMagick's raw profiles): hex or compressed, so not read. */
const RAW_PROFILES = /^Raw profile type (exif|app1|xmp)$/i;

const decoder = new TextDecoder();

/** Every JPEG marker segment before the image data: marker and payload. */
function jpegSegments(b: Uint8Array): { marker: number; data: Uint8Array }[] {
  const out: { marker: number; data: Uint8Array }[] = [];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const marker = b[i + 1]!;
    if (marker === 0xd9 || marker === 0xda) break;
    const length = (b[i + 2]! << 8) | b[i + 3]!;
    if (length < 2) break;
    out.push({ marker, data: b.subarray(i + 4, Math.min(b.length, i + 2 + length)) });
    i += 2 + length;
  }
  return out;
}

/** Every EXIF block of an image: a JPEG can have more than one APP1 Exif segment. */
function exifBlocks(b: Uint8Array, type: ImageType): Uint8Array[] {
  if (type !== "image/jpeg") {
    const one = findExif(b, type);
    return one ? [one] : [];
  }
  return jpegSegments(b)
    .filter((s) => s.marker === 0xe1 && ascii(s.data, 0, 6) === "Exif\0\0")
    .map((s) => s.data.subarray(6));
}

/** The length of a GIF's header: signature, screen descriptor and global colour table. */
const gifHeaderLength = (b: Uint8Array) => 13 + (b[10]! & 0x80 ? 3 * 2 ** ((b[10]! & 7) + 1) : 0);

/** A GIF's blocks after its header, with where each starts and ends; null if it can't be read to its trailer. */
export function gifBlocks(b: Uint8Array): { start: number; end: number; label: number; app?: string }[] | null {
  if (b.length < 13) return null;
  let i = gifHeaderLength(b);
  /** Past a run of sub-blocks starting at `j`, or -1. */
  const skip = (j: number) => {
    while (j < b.length && b[j] !== 0) j += b[j]! + 1;
    return j < b.length ? j + 1 : -1;
  };
  const out: { start: number; end: number; label: number; app?: string }[] = [];
  while (i < b.length) {
    const start = i;
    const introducer = b[i]!;
    if (introducer === 0x3b) return out; // trailer
    if (introducer === 0x21) {
      if (i + 2 >= b.length) return null;
      const label = b[i + 1]!;
      const app = label === 0xff && b[i + 2] === 11 ? ascii(b, i + 3, 11) : undefined;
      const end = skip(i + 2);
      if (end < 0) return null;
      out.push({ start, end, label, ...(app !== undefined ? { app } : {}) });
      i = end;
    } else if (introducer === 0x2c) {
      if (i + 10 >= b.length) return null;
      const local = b[i + 9]!;
      const data = i + 10 + (local & 0x80 ? 3 * 2 ** ((local & 7) + 1) : 0) + 1; // + LZW minimum code size
      const end = skip(data);
      if (end < 0) return null;
      out.push({ start, end, label: 0x2c });
      i = end;
    } else {
      return null;
    }
  }
  return null;
}

/**
 * The XMP packets of an image, as text; null for one that can't be read
 * (compressed, or a GIF that can't be parsed), which counts as possibly
 * holding a location.
 */
function xmpPackets(b: Uint8Array, type: ImageType): (string | null)[] {
  if (type === "image/jpeg") {
    const out: (string | null)[] = [];
    const extension: { offset: number; data: Uint8Array }[] = [];
    for (const s of jpegSegments(b)) {
      if (s.marker !== 0xe1) continue;
      if (ascii(s.data, 0, XMP_JPEG.length) === XMP_JPEG) out.push(decoder.decode(s.data.subarray(XMP_JPEG.length)));
      else if (ascii(s.data, 0, XMP_JPEG_EXTENSION.length) === XMP_JPEG_EXTENSION) {
        // GUID (32), full length (4), this part's offset (4), then the part.
        const at = XMP_JPEG_EXTENSION.length + 36;
        if (s.data.length < at + 4) out.push(null);
        else extension.push({ offset: new DataView(s.data.buffer, s.data.byteOffset + at, 4).getUint32(0), data: s.data.subarray(at + 4) });
      }
    }
    if (extension.length) out.push(extension.sort((x, y) => x.offset - y.offset).map((x) => decoder.decode(x.data)).join(""));
    return out;
  }
  if (type === "image/png") {
    const out: (string | null)[] = [];
    let i = 8;
    while (i + 12 <= b.length) {
      const length = ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
      const name = ascii(b, i + 4, 4);
      if (name === "IEND") break;
      const data = b.subarray(i + 8, Math.min(b.length, i + 8 + length));
      if (name === "iTXt" || name === "tEXt" || name === "zTXt") {
        const nul = data.indexOf(0);
        const keyword = nul < 0 ? "" : ascii(data, 0, nul);
        if (RAW_PROFILES.test(keyword) || (keyword === XMP_KEYWORD && name === "zTXt")) out.push(null);
        else if (keyword === XMP_KEYWORD && name === "tEXt") out.push(decoder.decode(data.subarray(nul + 1)));
        else if (keyword === XMP_KEYWORD) {
          // Compression flag and method, then language tag and translated keyword, each ending in NUL.
          if (data[nul + 1] !== 0) out.push(null);
          else {
            const lang = data.indexOf(0, nul + 3);
            const translated = lang < 0 ? -1 : data.indexOf(0, lang + 1);
            out.push(translated < 0 ? null : decoder.decode(data.subarray(translated + 1)));
          }
        }
      }
      i += 12 + length;
    }
    return out;
  }
  if (type === "image/webp") {
    const out: string[] = [];
    let i = 12;
    while (i + 8 <= b.length) {
      const name = ascii(b, i, 4);
      const length = (b[i + 4]! | (b[i + 5]! << 8) | (b[i + 6]! << 16) | (b[i + 7]! << 24)) >>> 0;
      if (name === "XMP ") out.push(decoder.decode(b.subarray(i + 8, i + 8 + length)));
      i += 8 + length + (length % 2);
    }
    return out;
  }
  const blocks = gifBlocks(b);
  if (!blocks) return [null];
  // The packet is written raw after the application identifier (GIF readers skip it as sub-blocks).
  return blocks.filter((x) => x.app === "XMP DataXMP").map((x) => decoder.decode(b.subarray(x.start + 14, x.end)));
}

/** GPS properties of XMP's EXIF schema, whatever prefix their namespace has. */
const XMP_GPS = /\bGPS(?:Dest)?(?:Latitude|Longitude)\b|\bGPS(?:Altitude|AreaInformation)\b/;

/** True if the image carries GPS location data, in EXIF or XMP; metadata that can't be read counts as carrying it. */
export function hasGpsLocation(b: Uint8Array, type: ImageType): boolean {
  if (exifBlocks(b, type).some(exifHasGps)) return true;
  return xmpPackets(b, type).some((x) => x === null || XMP_GPS.test(x));
}

/** Application extensions a GIF keeps when its metadata is removed: looping, and its colour profile. */
const GIF_KEPT_APPS = new Set(["NETSCAPE2.0", "ANIMEXTS1.0", "ICCRGBG1012"]);

/**
 * A GIF without its metadata: comments and application extensions other than
 * looping and the colour profile (XMP among them). Frames, timing and
 * transparency stay as they are. Null if it can't be read.
 */
export function stripGifMetadata(b: Uint8Array): Uint8Array | null {
  const blocks = gifBlocks(b);
  if (!blocks) return null;
  const kept = blocks.filter((x) => x.label !== 0xfe && (x.label !== 0xff || (x.app !== undefined && GIF_KEPT_APPS.has(x.app))));
  const parts = [b.subarray(0, gifHeaderLength(b)), ...kept.map((x) => b.subarray(x.start, x.end)), new Uint8Array([0x3b])];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
