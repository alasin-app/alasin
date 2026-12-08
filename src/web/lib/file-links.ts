// SPDX-License-Identifier: MIT
//
// The Markdown of links to attached files, as the editor writes and removes them.

/** The link text for a file: its name without the extension, with brackets escaped. */
export function fileLinkText(originalName: string): string {
  const file = originalName.split(/[\\/]/).pop() ?? "";
  const dot = file.lastIndexOf(".");
  return (dot > 0 ? file.slice(0, dot) : file).replace(/[[\]\\]/g, "\\$&").trim() || "file";
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The text with the link to `url` replaced by its link text (an upload that was removed). */
export function withoutLink(text: string, url: string): string {
  return text.replace(new RegExp(`\\[((?:\\\\.|[^\\]\\\\])*)\\]\\(${escapeRegExp(url)}\\)`), "$1");
}

/** A file size for people: "840 kB", "12.5 MB". */
export function fileSize(bytes: number, language = "en"): string {
  const units = ["B", "kB", "MB", "GB"];
  let n = bytes;
  let u = 0;
  while (n >= 1000 && u < units.length - 1) {
    n /= 1000;
    u++;
  }
  return `${n.toLocaleString(language, { maximumFractionDigits: u >= 2 ? 1 : 0 })} ${units[u]}`;
}
