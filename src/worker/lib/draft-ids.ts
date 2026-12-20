// SPDX-License-Identifier: MIT
//
// Draft IDs that are taken. Photos live in DRAFTS under `<id>/` and are
// deleted with whatever goes by that ID: a pending change discarded or
// published, an editing session saved. So an ID the client sends for a new one
// must not name a draft, in the drafts folder or in the Bin (whose drafts keep
// their photos until it's emptied): #215, #543.

import type { AlasinConfig } from "../../shared/config/schema";
import { isUlid } from "../../shared/ulid";
import type { Repo } from "./repo";

const TYPES = ["post", "page"] as const;

/** Whether `id` names a draft (pending changes included), in the drafts folder or in the Bin. */
export async function isDraftId(repo: Repo, config: AlasinConfig, id: string): Promise<boolean> {
  const paths = TYPES.flatMap((type) => [`${config.drafts.dir}/${type}s/${id}.md`, `${config.bin.dir}/${config.drafts.dir}/${type}s/${id}.md`]);
  return (await Promise.all(paths.map((p) => repo.getFile(p)))).some(Boolean);
}

/** The IDs of the drafts in the Bin: two requests. */
export async function binnedDraftIds(repo: Repo, config: AlasinConfig): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const type of TYPES) {
    for (const entry of await repo.listDir(`${config.bin.dir}/${config.drafts.dir}/${type}s`)) {
      const id = entry.name.replace(/\.md$/, "");
      if (entry.type === "file" && isUlid(id)) ids.add(id);
    }
  }
  return ids;
}
