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
