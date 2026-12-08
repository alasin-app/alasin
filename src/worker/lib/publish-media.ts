// SPDX-License-Identifier: MIT
//
// Copies a draft's images and attached files from the private DRAFTS bucket to
// the public MEDIA bucket when it is published. Never overwrites: every
// destination key is checked first, and a taken name gets `-2`, `-3`… (main
// image and its resized variants always share one name; a file has no variants
// and goes to `[files] path_pattern`). Each copy records where it came from, so a
// retry after a failure reuses the copies it already made instead of making
// new ones.

import type { AlasinConfig } from "../../shared/config/schema";
import { isFileExtension } from "../../shared/file-types";
import { uniqueBaseName } from "../../shared/image-names";
import { type Day, type DraftImageRef, mediaKey } from "../../shared/publish";

/** Custom metadata on copies in MEDIA: the DRAFTS key it was copied from. */
const SOURCE = "alasinSource";

export interface MediaSettings {
  pathPattern: string;
  /** `[files] path_pattern`, for attached files. */
  filesPathPattern: string;
  contentPrefix: string;
  cacheControl: string;
}

/** The settings publishing uses, from the site's configuration. */
export function mediaSettings(config: AlasinConfig): MediaSettings {
  return {
    pathPattern: config.media.path_pattern,
    filesPathPattern: config.files.path_pattern,
    contentPrefix: config.media.content_prefix,
    cacheControl: config.media.cache_control,
  };
}

/** `inline` with the file's name: a PDF opens in the browser and saves under its own name. */
export const inlineDisposition = (file: string) => `inline; filename="${file.split("/").pop()!.replace(/["\\]/g, "")}"`;

export class MissingImageError extends Error {
  constructor(readonly file: string) {
    super(`draft image ${file} not found`);
    this.name = "MissingImageError";
  }
}

const stemOf = (file: string) => file.replace(/\.[a-z]+$/, "");
const extOf = (file: string) => /\.([a-z]+)$/.exec(file)![1]!;

/** The resized variants of a main image among a draft's files: `<stem>-<width>.<ext>`. */
function variantsOf(main: string, files: string[]): { file: string; suffix: string }[] {
  const stem = stemOf(main);
  return files
    .map((f) => ({ f, m: /^(.*)-(\d{2,5})\.[a-z]+$/.exec(f) }))
    .filter((x) => x.m && x.m[1] === stem)
    .map((x) => ({ file: x.f, suffix: `-${x.m![2]}` }));
}

/**
 * Copies the referenced images with their variants, and the referenced files. Returns the public URL of
 * each referenced image, keyed `<draftId>/<file>`.
 */
export async function copyDraftImages(
  drafts: R2Bucket,
  media: R2Bucket,
  refs: DraftImageRef[],
  day: Day,
  settings: MediaSettings,
): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  /** Keys chosen in this publish, so two images never get the same name. */
  const reserved = new Set<string>();
  const listings = new Map<string, string[]>();

  for (const ref of refs) {
    let files = listings.get(ref.draftId);
    if (!files) {
      const listed = await drafts.list({ prefix: `${ref.draftId}/`, limit: 1000 });
      files = listed.objects.map((o) => o.key.slice(ref.draftId.length + 1));
      listings.set(ref.draftId, files);
    }
    if (!files.includes(ref.file)) throw new MissingImageError(ref.file);
    // A file is copied alone: `report-2024.pdf` is never a variant of `report.pdf`.
    const attached = isFileExtension(extOf(ref.file));
    const parts = [{ file: ref.file, suffix: "" }, ...(attached ? [] : variantsOf(ref.file, files))];
    const pattern = attached ? settings.filesPathPattern : settings.pathPattern;
    const keysFor = (base: string) => parts.map((p) => ({ source: `${ref.draftId}/${p.file}`, key: mediaKey(pattern, day, `${base}${p.suffix}`, extOf(p.file)) }));

    // A name is free if none of its keys exists, or each existing one is our own earlier copy.
    const base = await uniqueBaseName(stemOf(ref.file), async (candidate) => {
      for (const { source, key } of keysFor(candidate)) {
        if (reserved.has(key)) return true;
        const existing = await media.head(key);
        if (existing && existing.customMetadata?.[SOURCE] !== source) return true;
      }
      return false;
    });

    for (const { source, key } of keysFor(base)) {
      reserved.add(key);
      const existing = await media.head(key);
      if (existing) continue; // copied by an earlier attempt
      const object = await drafts.get(source);
      if (!object) throw new MissingImageError(source);
      const written = await media.put(key, await object.arrayBuffer(), {
        httpMetadata: {
          contentType: object.httpMetadata?.contentType,
          cacheControl: settings.cacheControl,
          ...(attached ? { contentDisposition: inlineDisposition(key) } : {}),
        },
        customMetadata: { [SOURCE]: source },
        // Never replace an object that appeared since the check above.
        onlyIf: { etagDoesNotMatch: "*" },
      });
      if (!written) throw new Error(`${key} appeared in MEDIA during publishing`);
    }
    urls.set(`${ref.draftId}/${ref.file}`, `${settings.contentPrefix}${keysFor(base)[0]!.key}`);
  }
  return urls;
}
