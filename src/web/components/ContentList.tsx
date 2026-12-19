// SPDX-License-Identifier: MIT
// The Posts and Pages sections: everything in the site repository of one kind,
// with as-you-type search, a state filter and category, author and tag
// filters. Posts are grouped by year and month, newest or oldest first, pages
// listed as a tree (a page's subpages under it, page-tree.ts), by title. Archived items show only under their filter, items in the
// Bin not at all. What the list shows is kept in its address (list-params.ts),
// so it can be shared.

import { ArrowDownUp, Check, ChevronDown, ChevronRight, RotateCw, Search as SearchIcon, Share, X } from "lucide-preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { categoryTree, isCategory } from "../../shared/categories";
import { ApiError, avatarUrl, type Me } from "../lib/api";
import { deleteArchived, rememberListSearch, republishArchived } from "../lib/archived";
import { authorKey, authorName, authorUser } from "../lib/authors";
import { type ContentItem, type ItemKind, valueCounts } from "../lib/content-index";
import { getLanguage, t, useLanguage } from "../lib/i18n";
import { type ListParams, listSearch, parseListParams } from "../lib/list-params";
import { hrefFor, linkHandler, navigate, replaceSearch, type Route, useSearch } from "../lib/router";
import { createSearch, snippet } from "../lib/search";
import type { SiteSettings } from "../lib/site";
import { type Holder, lockKey, useLocks } from "../lib/edit-lock";
import { type LastUpdate, useLastUpdated } from "../lib/last-updated";
import { useContent } from "../lib/use-content";
import { pageTree } from "../lib/page-tree";
import { PickerSheet } from "./PickerSheet";
import { ActionSheet } from "./Sheet";

/** Where a row leads; null for archived items (a sheet with Preview, Republish and Delete) and the Bin. */
export function routeFor(item: ContentItem): Route | null {
  if (item.state === "draft" && item.draftId && item.path.endsWith(`/${item.draftId}.md`)) {
    return { name: "editor", type: item.kind, id: item.draftId };
  }
  // Published, or marked draft in the content folders.
  if (item.state === "published" || item.state === "draft") return { name: "file", path: item.path };
  return null;
}

function Highlighted(props: { text: string; query: string }) {
  const parts = snippet(props.text, props.query);
  if (!parts) return null;
  return <span class="row-snippet">{parts.map((p) => (p.match ? <mark>{p.text}</mark> : p.text))}</span>;
}

function Byline(props: { item: ContentItem; site: SiteSettings; updated?: LastUpdate }) {
  const { item, updated } = props;
  const user = authorUser(item, props.site);
  const name = authorName(item, props.site);
  // The git author's name, as the site shows it (Hugo's git info).
  const by = updated ? updated.name || updated.login || "" : "";
  const when = updated ? new Date(updated.date).toLocaleDateString(getLanguage(), { day: "numeric", month: "short", year: "numeric" }) : "";
  if (!name && !updated) return null;
  return (
    <span class="row-byline">
      {user && <img class="avatar-tiny" src={avatarUrl(user.id)} alt="" width={16} height={16} />}
      {name && <span>{name}</span>}
      {updated && <span class="secondary">{t("content.updatedBy", { name: by, date: when })}</span>}
    </span>
  );
}

export function ContentRow(props: {
  item: ContentItem;
  site: SiteSettings;
  query?: string;
  showKind?: boolean;
  note?: string;
  updated?: LastUpdate;
  /** Who is editing it right now. */
  editing?: Holder;
  /** For rows without a page of their own (archived): what tapping does. */
  onActivate?: () => void;
  /** A page's level in the Pages tree: 0 at the top. */
  depth?: number;
}) {
  const { item } = props;
  const indent = props.depth ? { class: "row-nested", style: `--depth: ${props.depth}` } : { class: "", style: undefined };
  const route = routeFor(item);
  const title = (value: string) => props.site.categories.find((c) => isCategory(value, c.slug))?.title ?? value;
  const date = Number.isNaN(item.time) ? "" : new Date(item.time).toLocaleDateString(getLanguage(), { day: "numeric", month: "short", year: "numeric" });
  const kind = props.showKind ? (item.kind === "post" ? t("drafts.post") : t("drafts.page")) : "";
  const inner = (
    <>
      <span class="row-label">
        {item.title}
        <span class="row-subtitle">{[kind, date, ...item.categories.map(title), props.note].filter(Boolean).join(" · ")}</span>
        <Byline item={item} site={props.site} updated={props.updated} />
        {props.editing && <span class="row-editing">{t("content.beingEdited", { name: props.editing.name ?? props.editing.login })}</span>}
        {props.query && <Highlighted text={item.text} query={props.query} />}
      </span>
      {item.state === "draft" && <span class="badge badge-draft">{t("drafts.badge")}</span>}
      {item.state === "archived" && <span class="badge badge-draft">{t("content.archivedBadge")}</span>}
      {route && <ChevronRight class="chevron" size={18} aria-hidden="true" />}
    </>
  );
  return (
    <li>
      {route ? (
        <a class={`row row-link ${indent.class}`} style={indent.style} href={hrefFor(route)} onClick={linkHandler(route)}>
          {inner}
        </a>
      ) : props.onActivate ? (
        <button type="button" class={`row row-button-left ${indent.class}`} style={indent.style} onClick={props.onActivate}>
          {inner}
        </button>
      ) : (
        <div class={`row ${indent.class}`} style={indent.style}>
          {inner}
        </div>
      )}
    </li>
  );
}

/** Spinner while the list is read for the first time, or a retry button if that failed. */
export function ContentPlaceholder(props: { error: boolean; refresh: () => void }) {
  if (props.error) {
    return (
      <div class="empty-state">
        <p class="secondary">{t("content.loadError")}</p>
        <button type="button" class="btn btn-tinted" onClick={props.refresh}>
          {t("content.retry")}
        </button>
      </div>
    );
  }
  return (
    <div class="empty-state" role="status">
      <span class="spinner" aria-hidden="true" />
      <span class="secondary">{t("content.loading")}</span>
    </div>
  );
}

export function ContentList(props: { me: Me; kind: ItemKind }) {
  useLanguage();
  const { site, content, updating, error, refresh } = useContent(props.me);
  const address = useSearch();
  /** Categories, authors and tags to show (any of each; empty for all), from the address. */
  const { state: filter, categories, authors, tags, sort, query } = useMemo(() => parseListParams(address), [address]);
  const update = (change: Partial<ListParams>) => replaceSearch(listSearch({ ...parseListParams(location.search), ...change }));
  const setQuery = (q: string) => update({ query: q });
  const setCategories = (v: string[]) => update({ categories: v });
  const setAuthors = (v: string[]) => update({ authors: v });
  const setTags = (v: string[]) => update({ tags: v });
  /** "Link copied" for a moment, where the device has no share sheet. */
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const shareList = async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Cancelled, or not allowed.
    }
  };
  const [picker, setPicker] = useState<"categories" | "authors" | "tags" | null>(null);
  /** An archived item waiting for "Republish" to be confirmed, and any error. */
  const [republishing, setRepublishing] = useState<ContentItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const act = async (run: () => Promise<void>) => {
    setActionError(null);
    try {
      await run();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : t("error.generic"));
    }
  };
  const remove = (item: ContentItem) =>
    act(async () => {
      await deleteArchived(item);
      refresh();
    });
  const republish = (item: ContentItem) =>
    act(async () => {
      const path = await republishArchived(item);
      refresh();
      navigate({ name: "file", path });
    });
  const preview = (item: ContentItem) => {
    rememberListSearch(location.search);
    navigate({ name: "archived", path: item.path });
  };
  /** Years whose posts are shown; the current year to begin with. */
  const [openYears, setOpenYears] = useState<Set<string>>(() => new Set([String(new Date().getFullYear())]));

  const ofKind = useMemo(() => content?.items.filter((i) => i.kind === props.kind && i.state !== "bin") ?? [], [content, props.kind]);
  const search = useMemo(() => createSearch(ofKind), [ofKind]);

  const shown = useMemo(() => {
    let list = ofKind.filter((i) => (filter === "all" ? i.state !== "archived" : i.state === filter));
    // Posts that have any of the chosen categories themselves (not the categories below them).
    if (categories.length) list = list.filter((i) => i.categories.some((c) => categories.some((s) => isCategory(c, s))));
    if (authors.length && site) list = list.filter((i) => authors.includes(authorKey(i, site)));
    if (tags.length) list = list.filter((i) => i.tags.some((x) => tags.includes(x)));
    if (query.trim()) {
      const rank = new Map(search.find(query).map((p, n) => [p, n]));
      return list.filter((i) => rank.has(i.path)).sort((a, b) => rank.get(a.path)! - rank.get(b.path)!);
    }
    const time = (i: ContentItem) => (Number.isNaN(i.time) ? -Infinity : i.time);
    if (props.kind === "page") return list.sort((a, b) => a.title.localeCompare(b.title));
    return sort === "oldest" ? list.sort((a, b) => time(a) - time(b)) : list.sort((a, b) => time(b) - time(a));
  }, [ofKind, filter, categories, authors, tags, sort, query, search, site]);
  // One entry per person (by login where known), shown by their current name.
  const authorCounts = useMemo(() => (site ? valueCounts(ofKind, (i) => authorKey(i, site)) : []), [ofKind, site]);
  const authorLabel = (key: string) => {
    const item = site && ofKind.find((i) => authorKey(i, site) === key);
    return item && site ? authorName(item, site) : key;
  };
  const tagCounts = useMemo(() => valueCounts(ofKind, (i) => i.tags), [ofKind]);
  const filtering = categories.length > 0 || authors.length > 0 || tags.length > 0 || filter !== "all";

  const searching = query.trim() !== "";
  // Posts by year and month, in the chosen order; while searching, in order of relevance without groups.
  const groups = useMemo(() => {
    const out: { year: string; months: { label: string; items: ContentItem[] }[] }[] = [];
    if (props.kind !== "post" || searching) return out;
    for (const item of shown) {
      const d = Number.isNaN(item.time) ? null : new Date(item.time);
      const year = d ? String(d.getFullYear()) : t("content.noDate");
      const month = d ? d.toLocaleDateString(getLanguage(), { month: "long" }) : "";
      let g = out.at(-1);
      if (g?.year !== year) out.push((g = { year, months: [] }));
      let m = g.months.at(-1);
      if (m?.label !== month) g.months.push((m = { label: month, items: [] }));
      m.items.push(item);
    }
    return out;
  }, [shown, searching]);
  // Pages as a tree (by folder, as for Under); while searching, in order of relevance.
  const pageRows = useMemo(
    () => (props.kind === "page" && !searching && site ? pageTree(shown, site.folders.pages, site.folders.archive) : shown.map((item) => ({ item, depth: 0 }))),
    [shown, searching, site, props.kind],
  );
  const isOpen = (year: string) => openYears.has(year) || filtering;
  // Who last changed the rows on screen.
  const visible = props.kind === "post" && !searching ? groups.filter((g) => isOpen(g.year)).flatMap((g) => g.months.flatMap((m) => m.items)) : pageRows.slice(0, 100).map((r) => r.item);
  const updated = useLastUpdated(visible);
  const locks = useLocks();

  if (!site || !content) return <ContentPlaceholder error={error} refresh={refresh} />;

  const tree = categoryTree(site.categories);
  /** A filter button's label: "All …", the one chosen, or how many. */
  const pickLabel = (list: string[], all: string, label: (v: string) => string) =>
    list.length === 0 ? all : list.length === 1 ? label(list[0]!) : t("content.chosenCount", { n: String(list.length) });
  const categoryLabel = pickLabel(categories, t("content.anyCategory"), (v) => tree.find((c) => c.slug === v)?.title ?? v);
  const filters: [ListParams["state"], string][] = [
    ["all", t("content.filterAll")],
    ["draft", t("content.filterDrafts")],
    ["archived", t("content.filterArchived")],
  ];
  const toggleYear = (year: string) =>
    setOpenYears((s) => {
      const next = new Set(s);
      if (next.has(year)) next.delete(year);
      else next.add(year);
      return next;
    });

  return (
    <div class="content-list">
      <div class="list-controls">
        <div class="search-row">
          <label class="search-field">
            <SearchIcon size={17} aria-hidden="true" />
            <input
              type="search"
              value={query}
              placeholder={props.kind === "post" ? t("content.searchPosts") : t("content.searchPages")}
              aria-label={props.kind === "post" ? t("content.searchPosts") : t("content.searchPages")}
              enterKeyHint="search"
              onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            />
            {query && (
              <button type="button" class="search-clear" onClick={() => setQuery("")} aria-label={t("content.clearSearch")}>
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </label>
          <button type="button" class="btn-plain icon-button" onClick={refresh} disabled={updating} aria-label={t("content.refresh")} title={t("content.refresh")}>
            <RotateCw size={18} class={updating ? "spinning" : ""} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="btn-plain icon-button"
            onClick={() => void shareList()}
            aria-label={copied ? t("content.linkCopied") : t("content.shareList")}
            title={copied ? t("content.linkCopied") : t("content.shareList")}
          >
            {copied ? <Check size={18} aria-hidden="true" /> : <Share size={18} aria-hidden="true" />}
          </button>
        </div>
        <div class="list-filters">
          <div class="segmented" role="radiogroup" aria-label={t("content.filter")}>
            {filters.map(([f, label]) => (
              <button type="button" role="radio" aria-checked={filter === f} class={filter === f ? "selected" : ""} onClick={() => update({ state: f })}>
                {label}
              </button>
            ))}
          </div>

          {props.kind === "post" && (
            <button
              type="button"
              class={`btn btn-small ${sort === "oldest" ? "btn-tinted" : "btn-plain"}`}
              onClick={() => update({ sort: sort === "oldest" ? "newest" : "oldest" })}
            >
              <ArrowDownUp size={16} aria-hidden="true" />
              {sort === "oldest" ? t("content.sortOldest") : t("content.sortNewest")}
            </button>
          )}
          {site.categories.length > 0 && (
            <button type="button" class={`btn btn-small ${categories.length ? "btn-tinted" : "btn-plain"}`} onClick={() => setPicker("categories")}>
              {categoryLabel}
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          )}
          {authorCounts.length > 0 && (
            <button type="button" class={`btn btn-small ${authors.length ? "btn-tinted" : "btn-plain"}`} onClick={() => setPicker("authors")}>
              {pickLabel(authors, t("content.anyAuthor"), authorLabel)}
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          )}
          {tagCounts.length > 0 && (
            <button type="button" class={`btn btn-small ${tags.length ? "btn-tinted" : "btn-plain"}`} onClick={() => setPicker("tags")}>
              {pickLabel(tags, t("content.anyTag"), (v) => v)}
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        {content.stale && <p class="banner editor-banner">{t("content.offline")}</p>}
        {actionError && (
          <p class="banner banner-error editor-banner" role="alert">
            {actionError}
          </p>
        )}
      </div>

      {shown.length === 0 ? (
        <div class="empty-state">
          <p class="secondary">
            {searching || filtering ? t("content.noMatches") : props.kind === "post" ? t("content.noPosts") : t("content.noPages")}
          </p>
        </div>
      ) : props.kind === "post" && !searching ? (
        groups.map((g) => {
          const open = isOpen(g.year);
          const count = g.months.reduce((n, m) => n + m.items.length, 0);
          return (
            <section class="year-group">
              <button type="button" class="year-header" aria-expanded={open} onClick={() => toggleYear(g.year)}>
                {open ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
                <span>{g.year}</span>
                <span class="secondary">{count}</span>
              </button>
              {open &&
                g.months.map((m) => (
                  <>
                    {m.label && <h3 class="list-section-header">{m.label}</h3>}
                    <ul class="grouped-list">
                      {m.items.map((item) => (
                        <ContentRow
                          item={item}
                          site={site}
                          updated={updated.get(item.path)}
                          editing={locks.get(lockKey(item))}
                          onActivate={item.state === "archived" ? () => setRepublishing(item) : undefined}
                        />
                      ))}
                    </ul>
                  </>
                ))}
            </section>
          );
        })
      ) : (
        <ul class="grouped-list">
          {pageRows.map(({ item, depth }) => (
            <ContentRow
              item={item}
              site={site}
              query={query}
              depth={depth}
              updated={updated.get(item.path)}
              editing={locks.get(lockKey(item))}
              onActivate={item.state === "archived" ? () => setRepublishing(item) : undefined}
            />
          ))}
        </ul>
      )}

      <ActionSheet
        open={republishing !== null}
        onClose={() => setRepublishing(null)}
        title={republishing ? t("content.republishTitle", { title: republishing.title }) : ""}
        message={t("content.republishMessage")}
        actions={
          republishing
            ? [
                { label: t("content.preview"), onSelect: () => preview(republishing) },
                { label: t("content.republish"), onSelect: () => void republish(republishing) },
                { label: t("editor.delete"), destructive: true, onSelect: () => void remove(republishing) },
              ]
            : []
        }
        cancelLabel={t("common.cancel")}
      />
      <PickerSheet
        open={picker === "categories"}
        onClose={() => setPicker(null)}
        title={t("editor.categories")}
        allLabel={t("content.anyCategory")}
        options={tree.map((c) => ({ value: c.slug, label: c.title, depth: c.depth, hint: c.path.join(" › ") }))}
        selected={categories}
        onChange={setCategories}
      />
      <PickerSheet
        open={picker === "authors"}
        onClose={() => setPicker(null)}
        title={t("content.authors")}
        allLabel={t("content.anyAuthor")}
        options={authorCounts.map((a) => ({ value: a.value, label: authorLabel(a.value), count: a.count }))}
        selected={authors}
        onChange={setAuthors}
      />
      <PickerSheet
        open={picker === "tags"}
        onClose={() => setPicker(null)}
        title={t("editor.tags")}
        allLabel={t("content.anyTag")}
        options={tagCounts.map((x) => ({ value: x.value, label: x.value, count: x.count }))}
        selected={tags}
        onChange={setTags}
        searchable
      />
    </div>
  );
}
