// SPDX-License-Identifier: MIT
//
// Publish: everything saved but not on the site, published in one commit so
// the site builds once (POST /api/publish). Pending changes to published posts
// and pages start checked; drafts only if marked *Ready to publish*. A draft
// page goes with the draft pages under it. What can't go (changed elsewhere,
// someone else editing it, …) is held back with its reason; the rest is
// published.

import { useEffect, useMemo, useState } from "preact/hooks";
import { toLocalInput } from "../../shared/frontmatter";
import { api, ApiError, type Me, NetworkError } from "../lib/api";
import type { ContentItem } from "../lib/content-index";
import { t } from "../lib/i18n";
import { dropPublishedCopy } from "../lib/local-drafts";
import { type Publishable, publishables } from "../lib/publishables";
import { useContent } from "../lib/use-content";
import type { PublishAnswer } from "./Editor";
import { Sheet } from "./Sheet";

/** At most this many in one publish (the Worker's limit). */
const MAX_ITEMS = 20;

export function PublishSheet(props: { me: Me; open: boolean; onClose: () => void }) {
  const { content, refresh } = useContent(props.me);
  const all = useMemo(() => publishables(content?.items ?? []), [content]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PublishAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Each time it opens: the defaults, no earlier result.
  useEffect(() => {
    if (!props.open) return;
    setChecked(new Set(all.filter((p) => p.checked).map((p) => p.key)));
    setResult(null);
    setError(null);
  }, [props.open]);

  const toggle = (key: string) =>
    setChecked((c) => {
      const next = new Set(c);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const chosen = all.filter((p) => checked.has(p.key));

  const publish = async () => {
    if (!chosen.length || busy) return;
    setBusy(true);
    setError(null);
    try {
      const day = (i: ContentItem) => toLocalInput(i.date).slice(0, 10) || undefined;
      const res = await api<PublishAnswer>("/api/publish", {
        method: "POST",
        body: {
          items: chosen.map((p) =>
            p.kind === "change"
              ? { kind: "change", path: p.item.draftOf, id: p.item.draftId, sha: p.item.sha, day: day(p.item) }
              : { kind: "draft", type: p.item.kind, id: p.item.draftId, sha: p.item.sha, day: day(p.item) },
          ),
        },
      });
      // This device's copies of what went out are no longer needed, unless they have unsaved changes.
      for (const p of chosen) {
        if (res.held.some((h) => h.id === p.item.draftId)) continue;
        await dropPublishedCopy(props.me.user.id, p.item.kind, p.kind === "change" ? `file:${p.item.draftOf}` : p.item.draftId!);
      }
      for (const d of res.published) if (d.kind === "draft") await dropPublishedCopy(props.me.user.id, d.type, d.id);
      setResult(res);
      refresh();
    } catch (err) {
      if (err instanceof NetworkError) setError(t("editor.offline"));
      else setError(err instanceof ApiError ? err.message : t("error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const label = (p: Publishable) => {
    const what = p.kind === "change" ? t("publish.changed") : p.item.kind === "post" ? t("publish.newPost") : t("publish.newPage");
    return p.under ? `${what} · ${t("publish.withPagesUnder", { n: String(p.under) })}` : what;
  };

  return (
    <Sheet open={props.open} onClose={props.onClose} title={t("publish.title")} doneLabel={result ? t("common.done") : t("common.cancel")}>
      {result ? (
        <div role="status">
          <p class="sheet-note">{result.published.length ? t("publish.done", { n: String(result.published.length) }) : t("publish.nothing")}</p>
          {result.held.length > 0 && (
            <>
              <h3 class="list-section-header">{t("publish.heldBack")}</h3>
              <ul class="grouped-list">
                {result.held.map((h) => (
                  <li class="row">
                    <span class="row-label">{h.message}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : all.length === 0 ? (
        <p class="sheet-note">{t("publish.empty")}</p>
      ) : (
        <>
          <p class="sheet-note">{t("publish.intro")}</p>
          <ul class="grouped-list">
            {all.map((p) => (
              <li>
                <label class="row row-check">
                  <span class="row-label">
                    {p.item.title}
                    <span class="row-subtitle">{label(p)}</span>
                  </span>
                  <input type="checkbox" checked={checked.has(p.key)} onChange={() => toggle(p.key)} />
                </label>
              </li>
            ))}
          </ul>
          {chosen.length > MAX_ITEMS && <p class="banner banner-error">{t("publish.tooMany", { n: String(MAX_ITEMS) })}</p>}
          {error && (
            <p class="banner banner-error" role="alert">
              {error}
            </p>
          )}
          <div class="button-row">
            <button type="button" class="btn btn-filled" disabled={!chosen.length || chosen.length > MAX_ITEMS || busy} onClick={() => void publish()}>
              {busy ? t("editor.publishing") : t("publish.button", { n: String(chosen.length) })}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
