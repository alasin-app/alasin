// SPDX-License-Identifier: MIT
// App frame: a sidebar split view on iPad and desktop, a tab bar on iPhone.

import { siteLabel } from "../lib/current-site";
import { ChevronRight, Ellipsis, FileText, House, Image, Newspaper, PanelLeftClose, PanelLeftOpen, PenLine, Plus, Send, Tags, Trash2, Users } from "lucide-preact";
import type { ComponentType } from "preact";
import { useMemo, useState } from "preact/hooks";
import { avatarUrl, type Me } from "../lib/api";
import { type MessageKey, t, useLanguage } from "../lib/i18n";
import { type DraftKind, hrefFor, linkHandler, navigate, type Section, useRoute } from "../lib/router";
import { ulid } from "../../shared/ulid";
import { ContentList } from "./ContentList";
import { DraftsList } from "./DraftsList";
import { FileLibrary } from "./FileLibrary";
import { MediaLibrary } from "./MediaLibrary";
import { MyPosts } from "./MyPosts";
import { UsersList } from "./UsersList";
import { BinList } from "./BinList";
import { CategoriesManager } from "./CategoriesManager";
import { ArchivedView } from "./ArchivedView";
import { Editor } from "./Editor";
import { PublishSheet } from "./PublishSheet";
import { publishables } from "../lib/publishables";
import { settings } from "../lib/settings";
import { AccountSheet } from "./AccountSheet";
import { NavBar } from "./NavBar";
import { buildId, useNewBuild } from "../lib/new-build";
import { useContent } from "../lib/use-content";
import { mediaUsage } from "../lib/content-index";
import { useMediaBin } from "../lib/media-bin";

/** Alasin's own website: what's new, the features and how to get started. */
const WEBSITE = "https://alasin.app/";

type Icon = ComponentType<{ size?: number; "aria-hidden"?: "true" }>;

const SECTIONS: { route: Section; label: MessageKey; icon: Icon }[] = [
  { route: "home", label: "nav.home", icon: House },
  { route: "pages", label: "nav.pages", icon: FileText },
  { route: "posts", label: "nav.posts", icon: Newspaper },
  { route: "drafts", label: "nav.drafts", icon: PenLine },
  { route: "categories", label: "nav.categories", icon: Tags },
  { route: "media", label: "nav.media", icon: Image },
  { route: "bin", label: "nav.bin", icon: Trash2 },
  { route: "users", label: "nav.users", icon: Users },
];

const TABS: { route: Section; label: MessageKey; icon: Icon }[] = [
  { route: "home", label: "nav.home", icon: House },
  { route: "drafts", label: "nav.drafts", icon: PenLine },
  { route: "media", label: "nav.media", icon: Image },
  { route: "more", label: "nav.more", icon: Ellipsis },
];

const MORE: Section[] = ["pages", "posts", "categories", "bin", "users"];

export function EnvBadge() {
  return settings.environment ? <span class="badge badge-env">{settings.environment}</span> : null;
}

function AvatarButton(props: { me: Me; onClick: () => void }) {
  return (
    <button type="button" class="avatar-button" onClick={props.onClick} aria-label={t("account.title")}>
      <img class="avatar" src={avatarUrl(props.me.user.id)} alt="" width={32} height={32} />
    </button>
  );
}

const SIDEBAR_KEY = "alasin.sidebar";

function storedCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "collapsed";
  } catch {
    return false;
  }
}

/** Whether the sidebar shows icons only; remembered on this device. */
function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(storedCollapsed);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "expanded");
    } catch {
      // Private mode: the choice lasts for this visit only.
    }
  };
  return [collapsed, toggle];
}

/** Media, with which photos and files are used brought up to date on opening it. */
function MediaSection(props: { me: Me }) {
  const { site, content } = useContent(props.me);
  const used = useMemo(() => (content ? mediaUsage(content) : null), [content]);
  /** Photos, or the attached files (only on a site that accepts files). */
  const [kind, setKind] = useState<"photos" | "files">("photos");
  if (!site) {
    return (
      <div class="empty-state" role="status">
        <span class="spinner" aria-hidden="true" />
      </div>
    );
  }
  const files = !!site.files?.acceptedTypes.length;
  const showFiles = files && kind === "files";
  return (
    <>
      {files && (
        <div class="media-kind segmented" role="radiogroup" aria-label={t("media.kind")}>
          {(["photos", "files"] as const).map((k) => (
            <button type="button" role="radio" aria-checked={kind === k} class={kind === k ? "selected" : ""} onClick={() => setKind(k)}>
              {t(`media.kind.${k}`)}
            </button>
          ))}
        </div>
      )}
      <p class="secondary list-note">{t(showFiles ? "media.addFilesFromPost" : "media.addFromPost")}</p>
      {showFiles ? <FileLibrary site={site} used={used} manage /> : <MediaLibrary site={site} used={used} manage />}
    </>
  );
}

export function Shell(props: { me: Me; onLogout: () => void }) {
  useLanguage();
  const route = useRoute();
  const [accountOpen, setAccountOpen] = useState(false);
  const [collapsed, toggleSidebar] = useSidebarCollapsed();
  const newBuild = useNewBuild();
  // How many items are in the Bin, next to its name in the sidebar.
  const { content } = useContent(props.me);
  const binPhotos = useMediaBin().images;
  const binCount = (content?.items.filter((i) => i.state === "bin").length ?? 0) + (binPhotos?.length ?? 0);
  // The editor belongs to Drafts, a published or archived file to Posts (or Pages).
  const current: Section =
    route.name === "editor" ? "drafts" : route.name === "file" || route.name === "archived" ? (route.path.includes("/pages/") ? "pages" : "posts") : route.name;
  const section = SECTIONS.find((s) => s.route === current);
  const title = current === "more" ? t("nav.more") : t(section?.label ?? "nav.home");
  const tabActive = (r: Section) => r === current || (r === "more" && MORE.includes(current));
  const create = (type: DraftKind) => navigate({ name: "editor", type, id: ulid() });
  // Everything saved but not on the site: published together from the Publish sheet.
  const toPublish = useMemo(() => publishables(content?.items ?? []).length, [content]);
  const [publishOpen, setPublishOpen] = useState(false);

  return (
    <div class={`shell${route.name === "editor" || route.name === "file" || route.name === "archived" ? " editing" : ""}${collapsed ? " sidebar-collapsed" : ""}`}>
      <aside class="sidebar" aria-label={settings.appName}>
        <div class="sidebar-header">
          {collapsed ? (
            <EnvBadge />
          ) : (
            <span class="sidebar-app">
              {settings.appName} <EnvBadge />
              {props.me.multi && (
                <button type="button" class="sidebar-site" onClick={() => setAccountOpen(true)} title={t("sites.title")}>
                  {siteLabel(props.me.site)}
                </button>
              )}
            </span>
          )}
          <AvatarButton me={props.me} onClick={() => setAccountOpen(true)} />
        </div>
        <nav>
          <ul class="sidebar-list">
            {SECTIONS.map((s) => (
              <li>
                <a
                  href={hrefFor({ name: s.route })}
                  class={`sidebar-item${s.route === current ? " active" : ""}`}
                  aria-current={s.route === current ? "page" : undefined}
                  onClick={linkHandler({ name: s.route })}
                  title={collapsed ? t(s.label) : undefined}
                >
                  <s.icon size={22} aria-hidden="true" />
                  <span class={collapsed ? "visually-hidden" : undefined}>{t(s.label)}</span>
                  {s.route === "bin" && binCount > 0 && !collapsed && <span class="sidebar-count">{binCount}</span>}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div class="sidebar-footer">
          <button
            type="button"
            class="sidebar-toggle"
            onClick={toggleSidebar}
            aria-expanded={!collapsed}
            aria-label={collapsed ? t("nav.showSidebar") : t("nav.hideSidebar")}
            title={collapsed ? t("nav.showSidebar") : t("nav.hideSidebar")}
          >
            {collapsed ? <PanelLeftOpen size={22} aria-hidden="true" /> : <PanelLeftClose size={22} aria-hidden="true" />}
          </button>
          {!collapsed && (
            <span class="sidebar-build">
              <a href={WEBSITE} target="_blank" rel="noopener" title={t("account.website")}>
                alasin.app
              </a>
              {" · "}
              <span title={t("account.version")}>
                {props.me.version} · {buildId()}
              </span>
            </span>
          )}
        </div>
      </aside>

      <main class="content" id="main">
        {route.name === "editor" ? (
          <Editor key={route.id} me={props.me} source={{ kind: "draft", type: route.type, id: route.id }} />
        ) : route.name === "file" ? (
          <Editor key={route.path} me={props.me} source={{ kind: "file", path: route.path }} />
        ) : route.name === "archived" ? (
          <ArchivedView key={route.path} me={props.me} path={route.path} />
        ) : (
          <>
            <NavBar
              title={title}
              leading={<span class="nav-env"><EnvBadge /></span>}
              trailing={<AvatarButton me={props.me} onClick={() => setAccountOpen(true)} />}
            />
            {/* New post / New page: both on Home and Drafts, the list's own one on Posts and Pages (whatever its tab or filter); Publish (n) on all four when something waits. */}
            {(current === "home" || current === "drafts" || current === "posts" || current === "pages") && (
              <div class="button-row">
                {current !== "pages" && (
                  <button type="button" class="btn btn-filled" onClick={() => create("post")}>
                    <Plus size={20} aria-hidden="true" />
                    {t("home.newPost")}
                  </button>
                )}
                {current !== "posts" && (
                  <button type="button" class={`btn ${current === "pages" ? "btn-filled" : "btn-tinted"}`} onClick={() => create("page")}>
                    <Plus size={20} aria-hidden="true" />
                    {t("home.newPage")}
                  </button>
                )}
                {toPublish > 0 && (
                  <button type="button" class="btn btn-tinted" onClick={() => setPublishOpen(true)}>
                    <Send size={20} aria-hidden="true" />
                    {t("publish.openButton", { n: String(toPublish) })}
                  </button>
                )}
              </div>
            )}
            <PublishSheet me={props.me} open={publishOpen} onClose={() => setPublishOpen(false)} />
            {current === "more" ? (
              <ul class="grouped-list">
                {MORE.map((r) => {
                  const s = SECTIONS.find((x) => x.route === r)!;
                  return (
                    <li>
                      <a class="row row-link" href={hrefFor({ name: r })} onClick={linkHandler({ name: r })}>
                        <s.icon size={22} aria-hidden="true" />
                        <span class="row-label">{t(s.label)}</span>
                        <ChevronRight class="chevron" size={18} aria-hidden="true" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            ) : current === "drafts" ? (
              <DraftsList me={props.me} />
            ) : current === "categories" ? (
              <CategoriesManager me={props.me} />
            ) : current === "bin" ? (
              <BinList me={props.me} />
            ) : current === "media" ? (
              <MediaSection me={props.me} />
            ) : current === "users" ? (
              <UsersList />
            ) : current === "home" ? (
              <>
                <h2 class="list-title">{t("home.myDrafts")}</h2>
                <DraftsList me={props.me} mine />
                <MyPosts me={props.me} />
              </>
            ) : current === "posts" || current === "pages" ? (
              <ContentList key={current} me={props.me} kind={current === "posts" ? "post" : "page"} />
            ) : (
              <div class="empty-state">
                <h2 class="headline">{t("empty.title")}</h2>
                <p class="secondary">{t("empty.body")}</p>
              </div>
            )}
          </>
        )}
      </main>

      <nav class="tab-bar" aria-label={settings.appName}>
        {TABS.map((tab) => (
          <a
            href={hrefFor({ name: tab.route })}
            class={`tab${tabActive(tab.route) ? " active" : ""}`}
            aria-current={tabActive(tab.route) ? "page" : undefined}
            onClick={linkHandler({ name: tab.route })}
          >
            <tab.icon size={26} aria-hidden="true" />
            <span>{t(tab.label)}</span>
          </a>
        ))}
      </nav>

      {newBuild && (
        <div class="update-toast" role="status">
          <span>{t("app.newVersion")}</span>
          <button type="button" class="btn btn-filled btn-small" onClick={() => location.reload()}>
            {t("app.reload")}
          </button>
        </div>
      )}

      <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} me={props.me} onLogout={props.onLogout} />
    </div>
  );
}
