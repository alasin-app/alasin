// SPDX-License-Identifier: MIT
//
// Attached files (documents linked from posts and pages, not shown as images).
// Like images, a file's type is decided by its content, never by its name or
// declared type, and its extension comes from that type. Only types listed here
// can be configured, so nothing that a browser would run (HTML, SVG, scripts)
// can ever be accepted: the media domain serves files as they are.

export type FileType = "application/pdf";

/** Every type a site may accept in `[files] accepted_types`, with its extension. */
export const FILE_EXTENSIONS: Record<FileType, string> = { "application/pdf": "pdf" };

export const FILE_TYPES = Object.keys(FILE_EXTENSIONS) as [FileType, ...FileType[]];

/** Extensions of attached files, as in draft and published keys. */
export const FILE_EXTENSION_PATTERN = Object.values(FILE_EXTENSIONS).join("|");

/** True for an attached file's extension (`pdf`), false for an image's. */
export const isFileExtension = (ext: string): boolean => (Object.values(FILE_EXTENSIONS) as string[]).includes(ext);

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/**
 * The file type the bytes actually contain, or null. A PDF starts with `%PDF-`
 * (readers also accept it a little later, after junk; Alasin doesn't).
 */
export function sniffFileType(b: Uint8Array): FileType | null {
  if (b.length >= 5 && ascii(b, 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

/** A published file's key: an accepted file type's extension (any case, as files already in a bucket may have). */
export const ATTACHMENT = new RegExp(`\\.(?:${FILE_EXTENSION_PATTERN})$`, "i");

/**
 * The folder all published files are under: `[files] path_pattern` up to its
 * first placeholder's folder (`files/{yyyy}/{mm}/{name}.{ext}` → `files/`).
 */
export function filesRoot(pattern: string): string {
  const fixed = pattern.slice(0, pattern.indexOf("{") === -1 ? pattern.length : pattern.indexOf("{"));
  return fixed.slice(0, fixed.lastIndexOf("/") + 1);
}
