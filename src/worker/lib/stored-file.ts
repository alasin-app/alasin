// SPDX-License-Identifier: MIT
//
// Serving a stored image or attached file on the app's own origin (draft
// media and the Media Bin). The type comes from the key's extension, never
// from the type stored with the object: what is in the Bin came from MEDIA,
// which can hold files Alasin never uploaded (#545). Images also get a policy
// under which nothing in them runs or loads. PDFs don't, since browsers then
// refuse to show them, but their type is fixed and never sniffed.

import { inlineDisposition } from "./publish-media";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  pdf: "application/pdf",
};

/** The policy of a served image. */
export const IMAGE_POLICY = "default-src 'none'; sandbox";

/** The type a key is served as, by its extension; undefined for anything else. */
export const servedType = (key: string): string | undefined => TYPES[key.slice(key.lastIndexOf(".") + 1).toLowerCase()];

/** The object as a private, never cached response; null if its key isn't an image or a file Alasin serves. */
export function storedFileResponse(object: R2ObjectBody, key: string): Response | null {
  const type = servedType(key);
  if (!type) return null;
  const file = type === "application/pdf";
  return new Response(object.body, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(object.size),
      "Cache-Control": "private, no-store",
      "Content-Disposition": file ? inlineDisposition(key) : "inline",
      "X-Content-Type-Options": "nosniff",
      ...(file ? {} : { "Content-Security-Policy": IMAGE_POLICY }),
    },
  });
}
