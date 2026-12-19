// SPDX-License-Identifier: MIT
//
// An archived post or page, shown read-only so it can be judged before it is
// republished or moved to the Bin (#504). It looks like the editor showing a
// file someone else is editing, but takes no edit lock and keeps no copy on
// the device: nothing here can be changed. Tapping an archived item in the
// Pages or Posts list opens it here; Republish and Delete are here too
// (lib/archived.ts).

import { ChevronLeft } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";
import { categoryTree } from "../../shared/categories";
import { api, ApiError, type Me } from "../lib/api";
import { deleteArchived, redraftArchived, republishArchived, takeListSearch } from "../lib/archived";
import { authorName } from "../lib/authors";
import { type DraftDoc, parseDraft } from "../lib/draft-model";
import { getLanguage, t, useLanguage } from "../lib/i18n";
import { imageSrc } from "../lib/image-src";
import { navigate, replaceSearch } from "../lib/router";
import { loadSite, type SiteSettings } from "../lib/site";
import { useContent } from "../lib/use-content";
import { useVisibleTop } from "../lib/visual-viewport";
import { BodyEditor } from "./BodyEditor";
import { ActionSheet } from "./Sheet";

interface Loaded {
  site: SiteSettings;
  doc: DraftDoc;
  sha: string;
  /** Where it was published, and goes back to: its bundle's images are still there. */
  origin: string;
  type: "post" | "page";
}

const noop = () => {};

async function load(path: string): Promise<Loaded> {
  const site = await loadSite();
  const prefix = `${site.folders.archive}/`;
  if (!path.startsWith(prefix)) throw new ApiError(404, "not_found", t("archived.gone"));
  const origin = path.slice(prefix.length);
  let file: { content: string; sha: string };
  try {
    file = await api<{ content: string; sha: string }>(`/api/content/file?path=${encodeURIComponent(path)}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) throw new ApiError(404, "not_found", t("archived.gone"));
    throw err;
  }
  const doc = parseDraft(file.content, site);
  if (!doc) throw new ApiError(422, "invalid", t("archived.unreadable"));
  return { site, doc, sha: file.sha, origin, type: origin.startsWith(`${site.folders.pages}/`) ? "page" : "post" };
}

export function ArchivedView(props: { me: Me; path: string }) {
  useLanguage();
  useVisibleTop();
  const { update } = useContent(props.me);
  const [state, setState] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  /** Republish was refused because the page it was under is gone: offer it as a draft instead. */
  const [noParent, setNoParent] = useState(false);
  const [confirm, setConfirm] = useState<"republish" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    load(props.path).then(
      (l) => !cancelled && setState(l),
      (err) => !cancelled && setLoadError(err instanceof ApiError ? err.message : t("error.generic")),
    );
    return () => {
      cancelled = true;
    };
  }, [props.path]);

  const type = state?.type ?? (props.path.includes("/pages/") ? "page" : "post");
  const back = () => {
    navigate({ name: type === "page" ? "pages" : "posts" });
    replaceSearch(takeListSearch());
  };

  const act = async (action: "republish" | "redraft" | "delete") => {
    if (!state) return;
    setMessage(null);
    setNoParent(false);
    setBusy(true);
    try {
      const item = { path: props.path, sha: state.sha };
      if (action === "redraft") {
        const { type: draftType, draftId } = await redraftArchived(item);
        update();
        navigate({ name: "editor", type: draftType, id: draftId }, { replace: true });
      } else if (action === "republish") {
        const published = await republishArchived(item);
        update();
        navigate({ name: "file", path: published }, { replace: true });
      } else {
        await deleteArchived(item);
        update();
        back();
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "no_parent") setNoParent(true);
      else setMessage(err instanceof ApiError ? err.message : t("error.generic"));
      setBusy(false);
    }
  };

  const backButton = (
    <button type="button" class="btn-plain" onClick={back}>
      <ChevronLeft size={22} aria-hidden="true" />
      {type === "page" ? t("nav.pages") : t("nav.posts")}
    </button>
  );

  if (!state) {
    return (
      <div class="editor">
        <header class="nav-bar collapsed editor-bar">
          <div class="nav-leading">{backButton}</div>
        </header>
        {loadError ? (
          <p class="banner banner-error editor-banner" role="alert">
            {loadError}
          </p>
        ) : (
          <div class="center-screen" role="status">
            <span class="spinner" aria-hidden="true" />
            <span class="visually-hidden">{t("app.loading")}</span>
          </div>
        )}
      </div>
    );
  }

  const { site, doc } = state;
  const f = doc.form;
  const categories = categoryTree(site.categories);
  const categoryNode = (slug: string) => categories.find((c) => c.slug === slug);
  const dateText = Number.isNaN(Date.parse(f.date))
    ? ""
    : new Date(f.date).toLocaleString(getLanguage(), { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const title = f.title.trim() || state.origin;

  return (
    <div class="editor">
      <header class="nav-bar collapsed editor-bar">
        <div class="nav-leading">{backButton}</div>
        <div class="nav-inline-title editor-status">{t("content.archivedBadge")}</div>
      </header>

      <div class="banner banner-info editor-banner" role="status">
        <div>
          <p>{t(type === "page" ? "archived.bannerPage" : "archived.bannerPost")}</p>
          <div class="banner-actions">
            <button type="button" class="btn btn-tinted btn-small" disabled={busy} onClick={() => setConfirm("republish")}>
              {t("content.republish")}
            </button>
            <button type="button" class="btn btn-plain btn-small destructive" disabled={busy} onClick={() => setConfirm("delete")}>
              {t("editor.delete")}
            </button>
          </div>
        </div>
      </div>
      {noParent && (
        <div class="banner banner-error editor-banner" role="alert">
          <div>
            <p>{t("archived.noParent")}</p>
            <div class="banner-actions">
              <button type="button" class="btn btn-tinted btn-small" disabled={busy} onClick={() => void act("redraft")}>
                {t("archived.redraft")}
              </button>
            </div>
          </div>
        </div>
      )}
      {message && (
        <p class="banner banner-error editor-banner" role="alert">
          {message}
        </p>
      )}

      <div class="editor-body">
        <p class="eyebrow">{type === "post" ? t("archived.postLabel") : t("archived.pageLabel")}</p>
        <div class="title-wrap">
          <h1 class="title-input">{title}</h1>
        </div>

        <div class="details-summary">
          {f.cover && <img class="cover-thumb" src={imageSrc(site, f.cover, state.origin)} alt="" width={44} height={44} />}
          <div class="details-text">
            <p class="details-line">{[dateText, authorName(f, site), f.slug].filter(Boolean).join(" · ")}</p>
            {(f.categories.length > 0 || f.tags.length > 0) && (
              <p class="chips details-chips">
                {f.categories.map((c) => (
                  <span class="chip" title={categoryNode(c)?.path.join(" › ")}>
                    {categoryNode(c)?.title ?? c}
                  </span>
                ))}
                {f.tags.map((tag) => (
                  <span class="chip chip-tag">{tag}</span>
                ))}
              </p>
            )}
          </div>
        </div>

        <BodyEditor
          value={f.body}
          rich
          readOnly
          site={site}
          path={state.origin}
          onChange={noop}
          onReady={noop}
          onFiles={noop}
          onAddPhotos={noop}
          onImageText={noop}
          onTableCell={noop}
        />
      </div>

      <ActionSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "republish" ? t("content.republishTitle", { title }) : confirm === "delete" ? t("editor.deleteTitle", { title }) : ""}
        message={confirm === "republish" ? t("content.republishMessage") : confirm === "delete" ? t("archived.deleteMessage") : ""}
        actions={
          confirm
            ? [
                confirm === "republish"
                  ? { label: t("content.republish"), onSelect: () => void act("republish") }
                  : { label: t("editor.delete"), destructive: true, onSelect: () => void act("delete") },
              ]
            : []
        }
        cancelLabel={t("common.cancel")}
      />
    </div>
  );
}
