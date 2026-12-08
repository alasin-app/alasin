// SPDX-License-Identifier: MIT
// The published attached files (PDFs), apart from the photos: everything under
// `[files] path_pattern`'s folder, by folder (month), newest first, with name
// and size. Files are only added from a post or page; here they're found and
// opened, and orphaned ones (linked from nothing) can be moved to the Bin.

import { Check, FileText } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";
import { api, ApiError } from "../lib/api";
import { fileSize } from "../lib/file-links";
import { getLanguage, t, useLanguage } from "../lib/i18n";
import { refreshMediaBin } from "../lib/media-bin";
import type { SiteSettings } from "../lib/site-types";
import { monthLabel } from "./MediaLibrary";
import { ActionSheet } from "./Sheet";

interface LibraryFile {
  key: string;
  size: number;
  uploaded: string;
}
interface Page {
  prefix: string;
  files: LibraryFile[];
  cursor: string | null;
}

type Filter = "all" | "used" | "orphaned";

/** Files moved to the Bin per request (see routes/media-bin.ts). */
const DELETE_BATCH = 20;
/** At most this many list pages (1000 keys each) are read. */
const MAX_PAGES = 20;

const fileName = (key: string) => key.slice(key.lastIndexOf("/") + 1);
const folderOf = (key: string) => key.slice(0, key.lastIndexOf("/") + 1);

/** Every file under the files folder, and that folder. */
async function allFiles(): Promise<{ prefix: string; files: LibraryFile[] }> {
  const files: LibraryFile[] = [];
  let prefix = "";
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res: Page = await api<Page>(`/api/media/attachments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
    prefix = res.prefix;
    files.push(...res.files);
    cursor = res.cursor;
    if (!cursor) break;
  }
  return { prefix, files };
}

/** "files/2026/10/" → "October 2026"; any other folder by its path below the files folder. */
function folderLabel(folder: string, root: string): string {
  const label = monthLabel(folder);
  if (label !== folder) return label;
  return folder.slice(root.length).replace(/\/$/, "") || t("media.filesTop");
}

/**
 * The file list. `used` tells which files posts and pages link to (null until
 * the content is read), for the filter; with `manage`, orphaned files can be
 * selected and moved to the Bin.
 */
export function FileLibrary(props: { site: SiteSettings; used: ((key: string) => boolean) | null; manage?: boolean }) {
  useLanguage();
  const [listed, setListed] = useState<{ prefix: string; files: LibraryFile[] } | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [picked, setPicked] = useState<string[] | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (error) return;
    allFiles().then(setListed, () => setError(true));
  }, [error]);

  const { used } = props;
  const files = (listed?.files ?? []).filter((f) => !removed.has(f.key));
  const shown = used && filter !== "all" ? files.filter((f) => used(f.key) === (filter === "used")) : files;
  // By folder, newest first; within one, by name.
  const folders = new Map<string, LibraryFile[]>();
  for (const f of [...shown].sort((a, b) => fileName(a.key).localeCompare(fileName(b.key)))) {
    const folder = folderOf(f.key);
    folders.set(folder, [...(folders.get(folder) ?? []), f]);
  }
  const ordered = [...folders.keys()].sort((a, b) => b.localeCompare(a));

  const chooseFilter = (f: Filter) => {
    setFilter(f);
    if (f !== "orphaned") setPicked(null);
  };
  const toggle = (key: string) => setPicked((p) => (p ? (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]) : p));
  // Only what is still orphaned: content read meanwhile may link some of them now.
  const deleteKeys = () => (picked ?? []).filter((k) => used && !used(k));
  const moveToBin = async () => {
    const keys = deleteKeys();
    setBusy(true);
    setMessage(null);
    const done: string[] = [];
    try {
      for (let i = 0; i < keys.length; i += DELETE_BATCH) {
        const batch = keys.slice(i, i + DELETE_BATCH);
        await api("/api/media-bin/delete", { method: "POST", body: { keys: batch } });
        done.push(...batch);
      }
      setPicked(null);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("error.generic"));
      setPicked((p) => p?.filter((k) => !done.includes(k)) ?? null);
    } finally {
      setRemoved((r) => new Set([...r, ...done]));
      setBusy(false);
      void refreshMediaBin();
    }
  };

  if (error) {
    return (
      <div class="empty-state">
        <p class="secondary">{t("media.filesLoadFailed")}</p>
        <button type="button" class="btn btn-tinted" onClick={() => setError(false)}>
          {t("photos.retry")}
        </button>
      </div>
    );
  }
  if (!listed) {
    return (
      <div class="media-loading" role="status" aria-label={t("app.loading")}>
        <span class="spinner" aria-hidden="true" />
      </div>
    );
  }
  if (!files.length) {
    return (
      <div class="empty-state">
        <h2 class="headline">{t("media.filesEmptyTitle")}</h2>
        <p class="secondary">{t("media.filesEmptyBody")}</p>
      </div>
    );
  }
  const url = (key: string) => props.site.media.publicUrl + key;
  return (
    <div class="media-library">
      <div class="media-toolbar">
        <div class="media-filter segmented segmented-small" role="radiogroup" aria-label={t("media.filter")}>
          {(["all", "used", "orphaned"] as const).map((f) => (
            <button type="button" role="radio" aria-checked={filter === f} class={filter === f ? "selected" : ""} disabled={f !== "all" && !used} onClick={() => chooseFilter(f)}>
              {t(`media.filter.${f}`)}
            </button>
          ))}
        </div>
        {props.manage && filter === "orphaned" && (
          <div class="media-select">
            {picked && (
              <button type="button" class="btn btn-small btn-plain destructive" disabled={busy || !picked.length} onClick={() => setConfirming(true)}>
                {picked.length ? t("media.deleteN", { n: String(picked.length) }) : t("media.delete")}
              </button>
            )}
            <button type="button" class="btn btn-small btn-plain" disabled={busy} onClick={() => setPicked(picked ? null : [])}>
              {picked ? t("common.cancel") : t("media.select")}
            </button>
          </div>
        )}
      </div>
      {picked && <p class="secondary list-note">{t("media.selectFilesHint")}</p>}
      {message && (
        <p class="banner banner-error editor-banner" role="alert">
          {message}
        </p>
      )}
      {!shown.length && <p class="secondary list-note">{t(filter === "used" ? "media.noneUsedFiles" : "media.noneOrphanedFiles")}</p>}
      {ordered.map((folder) => (
        <section class="media-files">
          <h3 class="media-month-header">
            {folderLabel(folder, listed.prefix)}
            <span class="secondary media-count">{folders.get(folder)!.length}</span>
          </h3>
          <ul class="grouped-list">
            {folders.get(folder)!.map((f) => {
              const label = (
                <>
                  <FileText class="row-icon" size={20} aria-hidden="true" />
                  <span class="row-label">
                    {fileName(f.key)}
                    <span class="row-subtitle">{fileSize(f.size, getLanguage())}</span>
                  </span>
                </>
              );
              if (!picked) {
                return (
                  <li>
                    <a class="row row-button-left" href={url(f.key)} target="_blank" rel="noopener">
                      {label}
                    </a>
                  </li>
                );
              }
              const on = picked.includes(f.key);
              return (
                <li>
                  <button type="button" class="row row-button-left" aria-pressed={on} onClick={() => toggle(f.key)}>
                    {label}
                    {on && <Check class="row-checkmark" size={20} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <ActionSheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title={deleteKeys().length === 1 ? t("media.deleteFileTitleOne") : t("media.deleteFileTitle", { n: String(deleteKeys().length) })}
        message={t("media.deleteFileMessage")}
        actions={[{ label: t("media.moveToBin"), destructive: true, onSelect: () => void moveToBin() }]}
        cancelLabel={t("common.cancel")}
      />
    </div>
  );
}
