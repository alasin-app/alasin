// SPDX-License-Identifier: MIT
//
// Attaching files (PDFs): checked here first for a quick answer (the Worker
// checks again), then uploaded as they are to the draft's media, like a photo
// without processing or variants.

import { FILE_EXTENSIONS, type FileType, sniffFileType } from "../../shared/file-types";
import { apiPath } from "./current-site";
import { PhotoError, put, withRetry } from "./photos";
import type { SiteSettings } from "./site-types";

/** The file's type from its first bytes, if the site accepts it. */
export async function attachableType(file: Blob, site: SiteSettings): Promise<FileType | null> {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const type = sniffFileType(head);
  return type && (site.files?.acceptedTypes ?? []).includes(type) ? type : null;
}

/** Uploads an attached file; `onProgress` gets 0–1. Returns its draft media URL. */
export async function uploadFile(draftId: string, file: File, type: FileType, onProgress: (fraction: number) => void): Promise<string> {
  const res = await fetch(apiPath(`/api/draft-media/${draftId}/names`), {
    method: "POST",
    headers: { "X-Alasin": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ name: file.name, kind: "file" }),
  }).catch(() => {
    throw new PhotoError("network");
  });
  if (!res.ok) throw new PhotoError("server", res.statusText);
  const { base } = (await res.json()) as { base: string };
  const name = `${base}.${FILE_EXTENSIONS[type]}`;
  await withRetry(() => put(apiPath(`/api/draft-media/${draftId}/${name}`), file, type, (loaded) => onProgress(loaded / (file.size || 1))));
  onProgress(1);
  // As written in the draft: the same with or without sites (shown from apiPath()).
  return `/api/draft-media/${draftId}/${name}`;
}
