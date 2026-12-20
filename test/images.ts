// SPDX-License-Identifier: MIT
// Tiny synthetic image files for tests: valid headers, optional EXIF with or
// without GPS, and XMP (a packet given as text).

const enc = new TextEncoder();

function concat(...parts: (Uint8Array | number[])[]): Uint8Array {
  const arrays = parts.map((p) => (p instanceof Uint8Array ? p : new Uint8Array(p)));
  const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of arrays) {
    out.set(a, o);
    o += a.length;
  }
  return out;
}

/** A TIFF/EXIF block whose IFD0 has one entry: Orientation, or the GPS IFD pointer. */
export function tiff(opts: { gps: boolean; bigEndian?: boolean }): Uint8Array {
  const b = new Uint8Array(8 + 2 + 12 + 4);
  const v = new DataView(b.buffer);
  const le = !opts.bigEndian;
  b.set(enc.encode(le ? "II" : "MM"), 0);
  v.setUint16(2, 42, le);
  v.setUint32(4, 8, le);
  v.setUint16(8, 1, le);
  v.setUint16(10, opts.gps ? 0x8825 : 0x0112, le); // GPSInfo pointer or Orientation
  v.setUint16(12, opts.gps ? 4 : 3, le);
  v.setUint32(14, 1, le);
  v.setUint32(18, opts.gps ? 0 : 1, le);
  v.setUint32(22, 0, le);
  return b;
}

/** An XMP packet with a location (`gps`) or without one. */
export const xmpPacket = (gps: boolean) =>
  `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
  `<rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="Test"${gps ? ' exif:GPSLatitude="60,10.5N" exif:GPSLongitude="24,56.2E"' : ""}/>` +
  `</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

const app1 = (payload: Uint8Array) => [new Uint8Array([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff]), payload];

export function jpeg(opts: { exif?: boolean; gps?: boolean; bigEndian?: boolean; xmp?: string; xmpExtension?: string; secondExifGps?: boolean } = {}): Uint8Array {
  const parts: (Uint8Array | number[])[] = [[0xff, 0xd8]];
  if (opts.exif || opts.gps || opts.secondExifGps) {
    parts.push(...app1(concat(enc.encode("Exif\0\0"), tiff({ gps: !!opts.gps, bigEndian: opts.bigEndian }))));
  }
  if (opts.secondExifGps) parts.push(...app1(concat(enc.encode("Exif\0\0"), tiff({ gps: true }))));
  if (opts.xmp !== undefined) parts.push(...app1(concat(enc.encode("http://ns.adobe.com/xap/1.0/\0"), enc.encode(opts.xmp))));
  if (opts.xmpExtension !== undefined) {
    // Extended XMP in two parts, the second first: GUID, full length, offset, part.
    const text = enc.encode(opts.xmpExtension);
    const half = Math.floor(text.length / 2);
    for (const [offset, part] of [[half, text.subarray(half)], [0, text.subarray(0, half)]] as const) {
      const head = new Uint8Array(8);
      new DataView(head.buffer).setUint32(0, text.length);
      new DataView(head.buffer).setUint32(4, offset);
      parts.push(...app1(concat(enc.encode("http://ns.adobe.com/xmp/extension/\0"), enc.encode("0".repeat(32)), head, part)));
    }
  }
  parts.push([0xff, 0xdb, 0x00, 0x04, 0x00, 0x00], [0xff, 0xda, 0x00, 0x02], [0x11, 0x22], [0xff, 0xd9]);
  return concat(...parts);
}

function pngChunk(name: string, data: Uint8Array): Uint8Array {
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, data.length);
  return concat(len, enc.encode(name), data, [0, 0, 0, 0]);
}

export function png(opts: { gps?: boolean; xmp?: string; xmpChunk?: "iTXt" | "tEXt"; compressedXmp?: boolean; rawProfile?: string } = {}): Uint8Array {
  const keyword = enc.encode("XML:com.adobe.xmp\0");
  const xmp =
    opts.xmp === undefined
      ? new Uint8Array(0)
      : opts.xmpChunk === "tEXt"
        ? pngChunk("tEXt", concat(keyword, enc.encode(opts.xmp)))
        : pngChunk("iTXt", concat(keyword, [opts.compressedXmp ? 1 : 0, 0, 0, 0], enc.encode(opts.xmp)));
  return concat(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    pngChunk("IHDR", new Uint8Array(13)),
    opts.gps ? pngChunk("eXIf", tiff({ gps: true })) : new Uint8Array(0),
    xmp,
    opts.rawProfile ? pngChunk("tEXt", concat(enc.encode(`${opts.rawProfile}\0`), enc.encode("\nexif\n 8\n4578696600004949"))) : new Uint8Array(0),
    pngChunk("IEND", new Uint8Array(0)),
  );
}

export function webp(opts: { gps?: boolean; exifPrefix?: boolean; xmp?: string } = {}): Uint8Array {
  const chunk = (name: string, data: Uint8Array) => {
    const len = new Uint8Array(4);
    new DataView(len.buffer).setUint32(0, data.length, true);
    return concat(enc.encode(name), len, data, data.length % 2 ? [0] : []);
  };
  const body = concat(
    enc.encode("WEBP"),
    chunk("VP8 ", new Uint8Array(10)),
    opts.gps ? chunk("EXIF", opts.exifPrefix ? concat(enc.encode("Exif\0\0"), tiff({ gps: true })) : tiff({ gps: true })) : new Uint8Array(0),
    opts.xmp !== undefined ? chunk("XMP ", enc.encode(opts.xmp)) : new Uint8Array(0),
  );
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, body.length, true);
  return concat(enc.encode("RIFF"), size, body);
}

/** A 1×1 GIF, optionally looping, with a comment and with XMP (written as Adobe does: raw, then the "magic trailer"). */
export function gif(opts: { loop?: boolean; comment?: string; xmp?: string } = {}): Uint8Array {
  const magicTrailer = [0x01, ...Array.from({ length: 256 }, (_, i) => 255 - i), 0x00];
  return concat(
    enc.encode("GIF89a"),
    [1, 0, 1, 0, 0x80, 0, 0], // 1×1, a global colour table of two colours
    [0, 0, 0, 255, 255, 255],
    opts.loop ? concat([0x21, 0xff, 11], enc.encode("NETSCAPE2.0"), [3, 1, 0, 0, 0]) : [],
    opts.comment !== undefined ? concat([0x21, 0xfe, opts.comment.length], enc.encode(opts.comment), [0]) : [],
    opts.xmp !== undefined ? concat([0x21, 0xff, 11], enc.encode("XMP DataXMP"), enc.encode(opts.xmp), magicTrailer) : [],
    [0x21, 0xf9, 4, 0, 10, 0, 0, 0], // graphic control: 0.1 s
    [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0], // image descriptor
    [2, 2, 0x44, 0x01, 0], // LZW minimum code size, one sub-block, end
    [0x3b],
  );
}
export const svg = () => enc.encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
