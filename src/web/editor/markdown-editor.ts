// SPDX-License-Identifier: MIT
//
// The text editor: CodeMirror 6 on the Markdown itself. The Markdown is the
// document — nothing is converted back and forth, so a post's text changes
// only where the user types. In "rich" mode, live formatting shows it like a
// rich-text editor: headings, bold, italic and links formatted with their
// markers hidden (except where the cursor is), bullets for list markers, a bar
// for quotes, ↵ for line breaks, images inline with their text, galleries as
// cards that can be reordered and added to, tables as grids whose cells are
// edited in place one at a time, and other shortcodes as protected blocks. "markdown"
// mode shows the plain text.

import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { defineLanguageFacet, Language, LanguageSupport, syntaxTree } from "@codemirror/language";
import { GFM, parser as markdownParser } from "@lezer/markdown";
import { Annotation, Compartment, EditorSelection, EditorState, type Extension, RangeSetBuilder, StateEffect, StateField, type Text } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  placeholder as placeholderExt,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import { isQuoted, keepLineBreaks, quoteLines, richEnter, unquoteLines } from "../lib/line-breaks";
import { pastedVideo, shortcodeYoutubeId, youtubeThumbnail } from "../../shared/youtube";
import {
  addImagesAt,
  findGalleries,
  findShortcodes,
  galleryText,
  type GalleryBlock,
  type GalleryImage,
  type ImageTarget,
  setImageTitleAt,
  shortcodeSrc,
  standaloneImage,
} from "./blocks";
import {
  cellInfo,
  cellMarkdown,
  cellRuns,
  cellText,
  findTables,
  newTableText,
  nextCell,
  prevCell,
  rowLine,
  setCellAt,
  type TableAction,
  tableActionAt,
  tableAt,
  type TableBlock,
  type TableCellInfo,
  type TableTarget,
  wrapText,
} from "./tables";

export type { ImageTarget } from "./blocks";
export type { TableAction, TableCellInfo, TableTarget } from "./tables";

/** The table cell being edited: where it is, and what the table toolbar shows about it. */
export interface TableCellState {
  target: TableTarget;
  info: TableCellInfo;
}

export interface EditorOptions {
  /** Start read-only. */
  readOnly?: boolean;
  parent: HTMLElement;
  doc: string;
  rich: boolean;
  /** Nonce for CodeMirror's runtime <style> elements (Content-Security-Policy). */
  styleNonce?: string;
  gallery: string;
  /** The gallery wraps Markdown images, so a single image can become one. */
  galleryPaired: boolean;
  placeholder: string;
  labels: {
    moveEarlier: string;
    moveLater: string;
    remove: string;
    removeImage: string;
    gallery: string;
    shortcode: string;
    addPhotos: string;
    makeGallery: string;
    imageText: string;
    addText: string;
    table: string;
    editCell: string;
  };
  /** Image address to show for a Markdown image URL (e.g. /img/… → media domain). */
  resolveImage: (url: string) => string;
  /** Image address to show for a file a shortcode's src names (a page bundle's image), or null if it isn't one. */
  resolveFile?: (ref: string) => string | null;
  onChange: (text: string) => void;
  /** The + of a gallery or a single image: photos to add there (see MarkdownEditor.addImages). */
  onAddPhotos?: (target: ImageTarget) => void;
  /** A picture's text tapped: the text to edit (see MarkdownEditor.setImageTitle). */
  onImageText?: (target: ImageTarget, title: string) => void;
  /** The table cell being edited changed (null: none). Its row and column actions: MarkdownEditor.tableAction. */
  onTableCell?: (cell: TableCellState | null) => void;
  /** What a screen reader says for a table cell being edited (row 0: the header). */
  cellLabel?: (row: number, col: number) => string;
}

/** What the table widget does with the cell being edited (see createMarkdownEditor). */
interface CellHandlers {
  /** A cell tapped. */
  open: (pos: number, row: number, col: number) => void;
  /** Text typed in the cell being edited: written to the text at once. */
  input: (el: HTMLInputElement) => void;
  keydown: (e: KeyboardEvent) => void;
  focus: () => void;
  blur: (e: FocusEvent) => void;
}

/** What the widgets need besides the options: targets that follow the text as it changes. */
interface WidgetOptions extends EditorOptions {
  track: (pos: number, index: number | null) => ImageTarget;
  cell: CellHandlers;
}

/** The table cell being edited in place: its table (where it starts) and its row and column. */
type ActiveCell = TableTarget;
const setActiveCell = StateEffect.define<ActiveCell | null>();
/** The cell being edited. It follows the text, and ends when its table or cell is gone. */
const activeCell = StateField.define<ActiveCell | null>({
  create: () => null,
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setActiveCell)) return e.value;
    if (!value || !tr.docChanged) return value;
    const pos = tr.changes.mapPos(value.pos);
    const table = tableAt(tr.state.doc.toString(), pos);
    return table && rowLine(table, value.row) && value.col < table.cols ? { ...value, pos } : null;
  },
});

/** An image still uploading has no picture to show yet. */
const pending = (url: string) => url.startsWith("alasin-upload:");

function widgetButton(text: string, label: string, onClick: () => void, cls?: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.setAttribute("aria-label", label);
  b.title = label;
  if (cls) b.className = cls;
  b.addEventListener("mousedown", (e) => e.preventDefault());
  b.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return b;
}

/** The picture's text under it; tapping it edits the text. */
function captionButton(title: string, opts: WidgetOptions, target: () => ImageTarget): HTMLButtonElement {
  const { labels } = opts;
  const b = widgetButton(title || labels.addText, title ? `${labels.imageText}: ${title}` : labels.addText, () => opts.onImageText?.(target(), title), "cm-md-caption");
  if (!title) b.classList.add("cm-md-caption-empty");
  return b;
}

/**
 * Markdown (with GitHub's tables and strikethrough) straight from the Lezer
 * parser. @codemirror/lang-markdown would also bundle HTML, CSS and JavaScript
 * parsers for code blocks, which this editor doesn't need.
 */
const markdownLanguage = new LanguageSupport(new Language(defineLanguageFacet(), markdownParser.configure(GFM), [], "markdown"));

/** Marks changes coming from outside (not typed), so they aren't reported back. */
const External = Annotation.define<boolean>();

// ---------- Text changes ----------

/** Replaces the document with `next` as one minimal change (keeps undo history and scroll). */
function minimalChange(doc: Text, next: string) {
  const prev = doc.toString();
  if (prev === next) return null;
  let start = 0;
  while (start < prev.length && start < next.length && prev[start] === next[start]) start++;
  let endPrev = prev.length;
  let endNext = next.length;
  while (endPrev > start && endNext > start && prev[endPrev - 1] === next[endNext - 1]) {
    endPrev--;
    endNext--;
  }
  return { from: start, to: endPrev, insert: next.slice(start, endNext) };
}

/** Enter in rich text mode: see line-breaks.ts. (Markdown mode is raw: a plain new line.) */
function enter(view: EditorView): boolean {
  const sel = view.state.selection.main;
  if (!sel.empty) return false;
  const r = richEnter(view.state.doc.toString(), sel.head);
  if (!r) return false;
  const change = minimalChange(view.state.doc, r.text);
  if (!change) return false;
  view.dispatch({ changes: change, selection: EditorSelection.cursor(r.cursor), scrollIntoView: true, userEvent: "input" });
  return true;
}

/** Shift+Enter: a line break inside the paragraph (two trailing spaces), keeping a quote or list item going. */
function lineBreak(view: EditorView): boolean {
  const sel = view.state.selection.main;
  const line = view.state.doc.lineAt(sel.head);
  const quote = /^(\s*>\s?)/.exec(line.text);
  const item = /^(\s*(?:[-*+]|\d{1,9}[.)])\s+)/.exec(line.text);
  const cont = quote ? quote[1]! : item ? " ".repeat(item[1]!.length) : "";
  const before = view.state.doc.sliceString(line.from, sel.from).replace(/[ \t]+$/, "");
  const insert = `  \n${cont}`;
  const from = line.from + before.length;
  view.dispatch({ changes: { from, to: sel.to, insert }, selection: EditorSelection.cursor(from + insert.length), scrollIntoView: true, userEvent: "input" });
  return true;
}

export function wrapSelection(view: EditorView, before: string, after: string, sample: string) {
  const sel = view.state.selection.main;
  const text = view.state.sliceDoc(sel.from, sel.to) || sample;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: before + text + after },
    selection: EditorSelection.range(sel.from + before.length, sel.from + before.length + text.length),
    userEvent: "input",
  });
  view.focus();
}

export function prefixLines(view: EditorView, prefix: string) {
  const sel = view.state.selection.main;
  const first = view.state.doc.lineAt(sel.from);
  const last = view.state.doc.lineAt(sel.to);
  const changes = [];
  for (let n = first.number; n <= last.number; n++) {
    const line = view.state.doc.line(n);
    if (!line.text.startsWith(prefix)) changes.push({ from: line.from, insert: prefix });
  }
  view.dispatch({ changes, userEvent: "input" });
  view.focus();
}

/** Quotes the selected lines (line breaks within stanzas, ">" between them), or removes the quote. */
export function toggleQuote(view: EditorView) {
  const sel = view.state.selection.main;
  const first = view.state.doc.lineAt(sel.from);
  const last = view.state.doc.lineAt(sel.to);
  const lines = view.state.sliceDoc(first.from, last.to).split("\n");
  if (sel.empty && !first.text.trim()) {
    view.dispatch({ changes: { from: first.from, insert: "> " }, selection: EditorSelection.cursor(first.from + 2), userEvent: "input" });
  } else {
    const next = (isQuoted(lines) ? unquoteLines(lines) : quoteLines(lines)).join("\n");
    view.dispatch({ changes: { from: first.from, to: last.to, insert: next }, selection: EditorSelection.range(first.from, first.from + next.length), userEvent: "input" });
  }
  view.focus();
}

/** Makes the selected lines headings of `level` (2–6), or normal text with 0. */
export function setHeading(view: EditorView, level: number) {
  const sel = view.state.selection.main;
  const first = view.state.doc.lineAt(sel.from);
  const last = view.state.doc.lineAt(sel.to);
  const changes = [];
  for (let n = first.number; n <= last.number; n++) {
    const line = view.state.doc.line(n);
    if (!line.text.trim() && first.number !== last.number) continue;
    const existing = /^#{1,6}[ \t]+/.exec(line.text);
    const insert = level > 0 ? `${"#".repeat(level)} ` : "";
    changes.push({ from: line.from, to: line.from + (existing ? existing[0].length : 0), insert });
  }
  view.dispatch({ changes, userEvent: "input" });
  view.focus();
}

/** Inserts text at the cursor (or the end), as its own block separated by blank lines. Returns where the text starts. */
export function insertBlock(view: EditorView, text: string, at?: number): number {
  const doc = view.state.doc;
  const pos = Math.min(at ?? view.state.selection.main.head, doc.length);
  const before = doc.sliceString(0, pos);
  const after = doc.sliceString(pos);
  const lead = before.trim() === "" ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trail = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const insert = lead + text + trail;
  view.dispatch({ changes: { from: pos, insert }, selection: EditorSelection.cursor(pos + insert.length), scrollIntoView: true, userEvent: "input" });
  return pos + lead.length;
}

// ---------- Widgets ----------

class BulletWidget extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const s = document.createElement("span");
    s.className = "cm-md-bullet";
    s.textContent = "•";
    return s;
  }
}

class RuleWidget extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const s = document.createElement("span");
    s.className = "cm-md-rule";
    s.setAttribute("role", "separator");
    return s;
  }
}

class ImageWidget extends WidgetType {
  constructor(
    readonly src: string,
    readonly alt: string,
    readonly title: string,
    readonly pos: number,
    readonly opts: WidgetOptions,
  ) {
    super();
  }
  override eq(o: ImageWidget) {
    return o.src === this.src && o.alt === this.alt && o.title === this.title && o.pos === this.pos;
  }
  toDOM(view: EditorView) {
    const { labels } = this.opts;
    const wrap = document.createElement("div");
    wrap.className = "cm-md-image";
    const img = document.createElement("img");
    img.src = this.src;
    img.alt = this.alt;
    img.loading = "lazy";
    wrap.appendChild(img);
    const tools = document.createElement("div");
    tools.className = "cm-md-image-tools";
    if (this.opts.galleryPaired && this.opts.onAddPhotos) {
      tools.appendChild(widgetButton("+", labels.makeGallery, () => this.opts.onAddPhotos!(this.opts.track(this.pos, null))));
    }
    tools.appendChild(
      widgetButton("✕", labels.removeImage, () => {
        // Remove the image's line together with one blank line around it.
        const line = view.state.doc.lineAt(Math.min(this.pos, view.state.doc.length));
        let from = line.from;
        let to = Math.min(line.to + 1, view.state.doc.length);
        if (view.state.doc.sliceString(to, to + 1) === "\n") to += 1;
        else if (from > 0 && view.state.doc.sliceString(from - 2, from) === "\n\n") from -= 1;
        view.dispatch({ changes: { from, to }, userEvent: "delete" });
      }),
    );
    wrap.appendChild(tools);
    wrap.appendChild(captionButton(this.title, this.opts, () => this.opts.track(this.pos, null)));
    // Clicking the image puts the cursor right after it.
    wrap.addEventListener("mousedown", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      e.preventDefault();
      const line = view.state.doc.lineAt(Math.min(this.pos, view.state.doc.length));
      view.dispatch({ selection: EditorSelection.cursor(line.to) });
      view.focus();
    });
    return wrap;
  }
  override ignoreEvent() {
    return true;
  }
}

class ShortcodeWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly label: string,
    /** Where to show the image the shortcode's src names (a page bundle's file), if it names one. */
    readonly image: string | null,
  ) {
    super();
  }
  override eq(o: ShortcodeWidget) {
    return o.text === this.text && o.image === this.image;
  }
  toDOM() {
    const d = document.createElement("div");
    d.className = "cm-md-shortcode";
    d.title = this.label;
    const video = shortcodeYoutubeId(this.text);
    if (this.image) {
      // The image as the site shows it, with the shortcode below: shown, not edited here.
      d.classList.add("cm-md-figure");
      const img = document.createElement("img");
      img.src = this.image;
      img.alt = "";
      img.loading = "lazy";
      const code = document.createElement("span");
      code.textContent = this.text;
      d.append(img, code);
    } else if (video) {
      // A preview of the video: its thumbnail, with the shortcode below.
      d.classList.add("cm-md-youtube");
      const img = document.createElement("img");
      img.src = youtubeThumbnail(video);
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      const code = document.createElement("span");
      code.textContent = this.text;
      d.append(img, code);
    } else d.textContent = this.text;
    return d;
  }
  override ignoreEvent() {
    return true;
  }
}

/** Where to show the image a shortcode tag's src names, or null. */
function shortcodeImage(tag: string, opts: EditorOptions): string | null {
  const src = shortcodeSrc(tag);
  return src && opts.resolveFile ? opts.resolveFile(src) : null;
}

class GalleryWidget extends WidgetType {
  constructor(
    readonly block: GalleryBlock,
    readonly opts: WidgetOptions,
  ) {
    super();
  }
  override eq(o: GalleryWidget) {
    return o.block.from === this.block.from && o.block.to === this.block.to && o.block.images.map((i) => i.markdown).join() === this.block.images.map((i) => i.markdown).join();
  }
  private replace(view: EditorView, images: GalleryImage[]) {
    // The block may have moved since the widget was drawn: find it again by position.
    const current = findGalleries(view.state.doc.toString(), this.opts.gallery).find((g) => g.from === this.block.from);
    if (!current) return;
    const text = galleryText(current, images);
    let to = current.to;
    // Removing the last image removes the whole gallery and the blank line after it.
    if (!text && view.state.doc.sliceString(to, to + 2) === "\n\n") to += 1;
    if (!text && view.state.doc.sliceString(to, to + 1) === "\n") to += 1;
    view.dispatch({ changes: { from: current.from, to, insert: text }, userEvent: "input" });
  }
  toDOM(view: EditorView) {
    const { labels } = this.opts;
    const wrap = document.createElement("div");
    wrap.className = "cm-md-gallery";
    const head = document.createElement("div");
    head.className = "cm-md-gallery-head";
    head.textContent = `${labels.gallery} · ${this.block.images.length}`;
    wrap.appendChild(head);
    const grid = document.createElement("div");
    grid.className = "cm-md-gallery-grid";
    const images = this.block.images;
    let dragged = -1;
    images.forEach((image, i) => {
      const fig = document.createElement("figure");
      fig.draggable = true;
      const thumb = document.createElement("div");
      thumb.className = "cm-md-gallery-thumb";
      const img = document.createElement("img");
      if (pending(image.url)) thumb.classList.add("cm-md-pending");
      else img.src = this.opts.resolveImage(image.url);
      img.alt = image.alt;
      img.loading = "lazy";
      img.draggable = false;
      thumb.appendChild(img);
      const bar = document.createElement("div");
      bar.className = "cm-md-gallery-bar";
      const button = (text: string, label: string, onClick: () => void, disabled = false) => {
        const b = widgetButton(text, label, onClick);
        b.disabled = disabled;
        bar.appendChild(b);
      };
      const move = (to: number) => {
        const next = [...images];
        const [it] = next.splice(i, 1);
        next.splice(to, 0, it!);
        this.replace(view, next);
      };
      button("‹", labels.moveEarlier, () => move(i - 1), i === 0);
      button("›", labels.moveLater, () => move(i + 1), i === images.length - 1);
      button("✕", labels.remove, () => this.replace(view, images.filter((_, k) => k !== i)));
      thumb.appendChild(bar);
      fig.appendChild(thumb);
      if (!pending(image.url)) fig.appendChild(captionButton(image.title, this.opts, () => this.opts.track(this.block.from, i)));
      fig.addEventListener("dragstart", (e) => {
        dragged = i;
        e.dataTransfer?.setData("text/plain", String(i));
        fig.classList.add("dragging");
      });
      fig.addEventListener("dragend", () => fig.classList.remove("dragging"));
      fig.addEventListener("dragover", (e) => e.preventDefault());
      fig.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (dragged < 0 || dragged === i) return;
        const next = [...images];
        const [it] = next.splice(dragged, 1);
        next.splice(i, 0, it!);
        this.replace(view, next);
      });
      grid.appendChild(fig);
    });
    if (this.opts.onAddPhotos) {
      grid.appendChild(widgetButton("+", labels.addPhotos, () => this.opts.onAddPhotos!(this.opts.track(this.block.from, null)), "cm-md-gallery-add"));
    }
    wrap.appendChild(grid);
    return wrap;
  }
  override ignoreEvent() {
    return true;
  }
}

/** A cell's text with its formatting, built as elements and text nodes only (never as HTML). */
function cellContent(raw: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  const tags = { strong: "strong", em: "em", code: "code", strike: "s", link: "span" } as const;
  for (const run of cellRuns(raw)) {
    if ("br" in run) {
      frag.appendChild(document.createElement("br"));
      continue;
    }
    let node: Node = document.createTextNode(run.text);
    for (const mark of [...run.marks].reverse()) {
      const el = document.createElement(tags[mark]);
      if (mark === "link") el.className = "cm-md-link";
      el.appendChild(node);
      node = el;
    }
    frag.appendChild(node);
  }
  return frag;
}

class TableWidget extends WidgetType {
  constructor(
    readonly table: TableBlock,
    /** The table's Markdown, to tell when it has changed. */
    readonly text: string,
    /** The cell being edited in this table, or null. */
    readonly active: { row: number; col: number } | null,
    readonly opts: WidgetOptions,
  ) {
    super();
  }
  override eq(o: TableWidget) {
    return o.table.from === this.table.from && o.text === this.text && o.active?.row === this.active?.row && o.active?.col === this.active?.col;
  }
  /**
   * Typing in the cell being edited writes it to the text at every key. The
   * grid is kept as it is then, so the field keeps the focus and the cursor:
   * only when nothing but that cell changed, to what its field shows.
   */
  override updateDOM(dom: HTMLElement, _view: EditorView, from: TableWidget): boolean {
    const a = this.active;
    const t = this.table;
    const o = from.table;
    if (!a || from.active?.row !== a.row || from.active.col !== a.col || o.from !== t.from || o.cols !== t.cols || o.rows.length !== t.rows.length) return false;
    if (o.aligns.join() !== t.aligns.join()) return false;
    for (let row = 0; row <= t.rows.length; row++) {
      for (let col = 0; col < t.cols; col++) {
        if (row === a.row && col === a.col) continue;
        if (cellText(o, row, col) !== cellText(t, row, col)) return false;
      }
    }
    const input = dom.querySelector<HTMLInputElement>(".cm-md-cell-input");
    return !!input && cellMarkdown(input.value) === cellMarkdown(cellText(t, a.row, a.col));
  }
  toDOM() {
    const { labels, cell: handlers } = this.opts;
    const t = this.table;
    const wrap = document.createElement("div");
    wrap.className = this.active ? "cm-md-table cm-md-table-active" : "cm-md-table";
    const head = document.createElement("div");
    head.className = "cm-md-table-head";
    head.textContent = `${labels.table} · ${t.cols} × ${t.rows.length + 1}`;
    const scroll = document.createElement("div");
    scroll.className = "cm-md-table-scroll";
    const table = document.createElement("table");
    const section = (tag: "thead" | "tbody", from: number, to: number) => {
      const s = document.createElement(tag);
      for (let row = from; row < to; row++) {
        const tr = document.createElement("tr");
        for (let col = 0; col < t.cols; col++) {
          const cell = document.createElement(row === 0 ? "th" : "td");
          if (t.aligns[col]) cell.style.textAlign = t.aligns[col]!;
          if (this.active?.row === row && this.active.col === col) {
            cell.className = "cm-md-cell-active";
            cell.appendChild(this.cellInput(row, col));
          } else {
            const raw = (row === 0 ? t.header : t.rows[row - 1]!).cells[col]?.text ?? "";
            const b = widgetButton("", labels.editCell, () => handlers.open(t.from, row, col), "cm-md-cell");
            b.appendChild(cellContent(raw));
            // Read out as the cell's text, as for a picture's text.
            if (b.textContent) b.setAttribute("aria-label", `${labels.editCell}: ${b.textContent}`);
            cell.appendChild(b);
          }
          tr.appendChild(cell);
        }
        s.appendChild(tr);
      }
      return s;
    };
    table.append(section("thead", 0, 1), section("tbody", 1, t.rows.length + 1));
    scroll.appendChild(table);
    wrap.append(head, scroll);
    return wrap;
  }
  /** The cell being edited: its Markdown in a text field, typed in place. */
  private cellInput(row: number, col: number): HTMLInputElement {
    const { cell: handlers } = this.opts;
    const input = document.createElement("input");
    input.type = "text";
    input.className = "cm-md-cell-input";
    input.value = cellText(this.table, row, col);
    input.size = Math.max(6, input.value.length + 1);
    input.setAttribute("autocapitalize", "sentences");
    input.setAttribute("enterkeyhint", "next");
    const label = this.opts.cellLabel?.(row, col);
    if (label) input.setAttribute("aria-label", label);
    input.addEventListener("input", () => {
      input.size = Math.max(6, input.value.length + 1);
      handlers.input(input);
    });
    input.addEventListener("keydown", handlers.keydown);
    input.addEventListener("focus", handlers.focus);
    input.addEventListener("blur", handlers.blur);
    return input;
  }
  override ignoreEvent() {
    return true;
  }
}

// ---------- Live formatting ----------

/** Block widgets (galleries, shortcodes, standalone images) come from a state field. */
function blockDecorations(opts: WidgetOptions) {
  const build = (state: EditorState): DecorationSet => {
    const text = state.doc.toString();
    const ranges: { from: number; to: number; deco: Decoration }[] = [];
    const galleries = findGalleries(text, opts.gallery).filter((g) => g.editable);
    const inGallery = (pos: number) => galleries.some((g) => pos >= g.from && pos <= g.to);
    for (const g of galleries) {
      ranges.push({ from: g.from, to: g.to, deco: Decoration.replace({ widget: new GalleryWidget(g, opts), block: true }) });
    }
    const active = state.field(activeCell, false) ?? null;
    for (const t of findTables(text)) {
      if (inGallery(t.from)) continue;
      const cell = active?.pos === t.from ? { row: active.row, col: active.col } : null;
      ranges.push({ from: t.from, to: t.to, deco: Decoration.replace({ widget: new TableWidget(t, text.slice(t.from, t.to), cell, opts), block: true }) });
    }
    for (const s of findShortcodes(text, opts.gallery)) {
      if (inGallery(s.from)) continue;
      ranges.push({ from: s.from, to: s.to, deco: Decoration.replace({ widget: new ShortcodeWidget(s.text, opts.labels.shortcode, shortcodeImage(s.text, opts)), block: true }) });
    }
    for (let n = 1; n <= state.doc.lines; n++) {
      const line = state.doc.line(n);
      if (inGallery(line.from)) continue;
      const img = standaloneImage(line.text);
      if (img && !pending(img.url)) {
        ranges.push({
          from: line.from,
          to: line.to,
          deco: Decoration.replace({ widget: new ImageWidget(opts.resolveImage(img.url), img.alt, img.title, line.from, opts), block: true }),
        });
      }
    }
    ranges.sort((a, b) => a.from - b.from || a.to - b.to);
    const b = new RangeSetBuilder<Decoration>();
    let last = -1;
    for (const r of ranges) {
      if (r.from < last) continue;
      b.add(r.from, r.to, r.deco);
      last = r.to;
    }
    return b.finish();
  };
  const field = StateField.define<DecorationSet>({
    create: build,
    update: (deco, tr) => (tr.docChanged || tr.effects.some((e) => e.is(setActiveCell)) ? build(tr.state) : deco),
    provide: (f) => [EditorView.decorations.from(f), EditorView.atomicRanges.of((view) => view.state.field(f))],
  });
  return field;
}

const hide = Decoration.replace({});

/** Inline formatting from the Markdown syntax tree, for the visible part of the document. */
function inlineDecorations() {
  const bullet = Decoration.replace({ widget: new BulletWidget() });
  const rule = Decoration.replace({ widget: new RuleWidget() });
  const mark = (cls: string) => Decoration.mark({ class: cls });
  const lineDeco = (cls: string) => Decoration.line({ class: cls });

  const build = (view: EditorView): DecorationSet => {
    const { state } = view;
    const sel = state.selection.ranges;
    // Markers show only where the user is editing: never while the editor isn't focused.
    const focused = view.hasFocus;
    const touches = (from: number, to: number) => focused && sel.some((r) => r.from <= to && r.to >= from);
    const items: { from: number; to: number; deco: Decoration }[] = [];
    for (const { from, to } of view.visibleRanges) {
      syntaxTree(state).iterate({
        from,
        to,
        enter: (node) => {
          const n = node.name;
          const h = /^ATXHeading(\d)$/.exec(n);
          if (h) {
            items.push({ from: state.doc.lineAt(node.from).from, to: state.doc.lineAt(node.from).from, deco: lineDeco(`cm-md-h cm-md-h${h[1]}`) });
            return;
          }
          if (n === "HeaderMark") {
            if (!touches(node.from, node.to + 1)) {
              const after = state.doc.sliceString(node.to, node.to + 1) === " " ? 1 : 0;
              items.push({ from: node.from, to: node.to + after, deco: hide });
            }
            return;
          }
          if (n === "StrongEmphasis") items.push({ from: node.from, to: node.to, deco: mark("cm-md-strong") });
          if (n === "Emphasis") items.push({ from: node.from, to: node.to, deco: mark("cm-md-em") });
          if (n === "Strikethrough") items.push({ from: node.from, to: node.to, deco: mark("cm-md-strike") });
          if (n === "InlineCode") items.push({ from: node.from, to: node.to, deco: mark("cm-md-code") });
          if (n === "Link") items.push({ from: node.from, to: node.to, deco: mark("cm-md-link") });
          if (n === "EmphasisMark" || n === "CodeMark" || n === "StrikethroughMark") {
            const parent = node.node.parent;
            if (parent && parent.name !== "FencedCode" && !touches(parent.from, parent.to)) items.push({ from: node.from, to: node.to, deco: hide });
            return;
          }
          if (n === "LinkMark" || n === "URL" || n === "LinkTitle") {
            const parent = node.node.parent;
            if (parent?.name === "Link" && !touches(parent.from, parent.to)) items.push({ from: node.from, to: node.to, deco: hide });
            return;
          }
          if (n === "Blockquote") {
            for (let pos = node.from; pos <= node.to; ) {
              const l = state.doc.lineAt(pos);
              items.push({ from: l.from, to: l.from, deco: lineDeco("cm-md-quote") });
              pos = l.to + 1;
            }
            return;
          }
          if (n === "QuoteMark") {
            if (!touches(node.from, node.to + 1)) {
              const after = state.doc.sliceString(node.to, node.to + 1) === " " ? 1 : 0;
              items.push({ from: node.from, to: node.to + after, deco: hide });
            }
            return;
          }
          if (n === "ListMark") {
            const list = node.node.parent?.parent;
            if (list?.name === "BulletList" && !touches(node.from, node.to + 1)) items.push({ from: node.from, to: node.to, deco: bullet });
            return;
          }
          // Line breaks (two trailing spaces) need no marker: each line already shows on its own.
          if (n === "HorizontalRule") {
            items.push({ from: state.doc.lineAt(node.from).from, to: state.doc.lineAt(node.from).from, deco: lineDeco("cm-md-hr") });
            // A line across, unless the cursor is on it.
            if (!touches(node.from, node.to)) items.push({ from: node.from, to: node.to, deco: rule });
            return;
          }
          if (n === "FencedCode") {
            for (let pos = node.from; pos <= node.to; ) {
              const l = state.doc.lineAt(pos);
              items.push({ from: l.from, to: l.from, deco: lineDeco("cm-md-codeblock") });
              pos = l.to + 1;
            }
            return false;
          }
          return;
        },
      });
    }
    // RangeSetBuilder needs sorted input; line decorations (zero length) first at a position.
    items.sort((a, b) => a.from - b.from || (a.to - a.from) - (b.to - b.from) || a.to - b.to);
    const b = new RangeSetBuilder<Decoration>();
    let lastReplaceEnd = -1;
    for (const it of items) {
      const isReplace = it.from !== it.to && (it.deco.spec.widget !== undefined || it.deco === hide);
      if (isReplace) {
        if (it.from < lastReplaceEnd) continue;
        lastReplaceEnd = it.to;
      }
      b.add(it.from, it.to, it.deco);
    }
    return b.finish();
  };

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.selectionSet || u.viewportChanged || u.focusChanged) this.decorations = build(u.view);
      }
    },
    { decorations: (v) => v.decorations },
  );
}

function richExtensions(opts: WidgetOptions): Extension {
  return [inlineDecorations(), blockDecorations(opts), EditorView.editorAttributes.of({ class: "cm-rich" })];
}

export interface MarkdownEditor {
  view: EditorView;
  setText: (text: string) => void;
  setRich: (rich: boolean) => void;
  /** No editing at all (someone else is editing): no typing, and widget buttons are hidden. */
  setReadOnly: (readOnly: boolean) => void;
  /** Wraps the selection (or a sample word) in markers, e.g. ** for bold. */
  wrap: (before: string, after: string, sample: string) => void;
  /** Adds a prefix to the selected lines, e.g. "- ". */
  prefix: (prefix: string) => void;
  /** Heading level 2–5 for the selected lines, or 0 for normal text. */
  heading: (level: number) => void;
  /** Quotes the selected lines, or removes the quote. */
  quote: () => void;
  /** Inserts a block of text at the cursor, separated by blank lines. */
  insertBlock: (text: string) => void;
  /** Adds images (their Markdown) to the gallery or single image a + was tapped on. False if it's no longer there. */
  addImages: (target: ImageTarget, images: string[]) => boolean;
  /** Sets the text of the picture that was tapped (nothing if it's no longer there). */
  setImageTitle: (target: ImageTarget, title: string) => void;
  /** Inserts a new table (a header and one row) at the cursor, and in rich mode starts editing its first cell. */
  insertTable: () => void;
  /** Adds, moves or removes a row or column of the cell being edited, sets its column's alignment or removes the table. */
  tableAction: (action: TableAction) => void;
  /** Wraps the selection in the cell being edited in markers. False if no cell is being edited. */
  wrapCell: (before: string, after: string, sample: string) => boolean;
  /** Stops editing the table cell. */
  leaveTable: () => void;
  /** Puts the focus back in the table cell being edited (from the table toolbar). */
  focusCell: () => void;
  destroy: () => void;
}

export function createMarkdownEditor(opts: EditorOptions): MarkdownEditor {
  const live = new Compartment();
  const lock = new Compartment();
  const readOnlyExtensions = (ro: boolean): Extension =>
    ro ? [EditorState.readOnly.of(true), EditorView.editable.of(false), EditorView.editorAttributes.of({ class: "cm-readonly" })] : [];
  let rich = opts.rich;
  // Targets handed out to the app follow the text while a sheet is open
  // (uploads finishing elsewhere in the text move them). Only the latest few matter.
  let targets: { pos: number }[] = [];
  const keep = <T extends { pos: number }>(target: T): T => {
    targets = [...targets.slice(-3), target];
    return target;
  };

  // ---- The table cell being edited ----
  // Typing in a cell writes it to the text at every key, like typing anywhere
  // else (saving, undo and the unsaved-changes dot see it at once); the table
  // widget keeps its grid meanwhile (TableWidget.updateDOM).
  /** While the editor itself redraws the table, the field losing focus means nothing. */
  let busy = false;
  const quietly = (fn: () => void) => {
    busy = true;
    try {
      fn();
    } finally {
      busy = false;
    }
  };
  const active = () => view.state.field(activeCell);
  const cellInput = () => view.contentDOM.querySelector<HTMLInputElement>(".cm-md-cell-input");
  /** Whether the cell's field had the focus (to give it back if the table is redrawn under it). */
  let cellFocused = false;
  /** Focuses the cell's field, its text selected (to type over) or the cursor at the end. */
  const focusCell = (select: boolean) => {
    const el = cellInput();
    if (!el) return;
    el.focus();
    if (select) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
  };
  const openCell = (pos: number, row: number, col: number, select: boolean) => {
    if (!rich || view.state.readOnly) return;
    quietly(() => view.dispatch({ effects: setActiveCell.of({ pos, row, col }) }));
    focusCell(select);
  };
  /** Stops editing the cell: puts the cursor after the table, or leaves the focus where it is. */
  const leaveTable = (cursorAfter = false) => {
    const a = active();
    if (!a) return;
    const table = tableAt(view.state.doc.toString(), a.pos);
    cellFocused = false;
    quietly(() => view.dispatch({ effects: setActiveCell.of(null), ...(cursorAfter && table ? { selection: EditorSelection.cursor(table.to) } : {}) }));
    if (cursorAfter) view.focus();
  };
  const tableAction = (action: TableAction) => {
    const a = active();
    const edit = a && tableActionAt(view.state.doc.toString(), a, action);
    if (!a || !edit) return focusCell(false);
    const changes = view.state.changes(edit.change);
    const next = edit.next ? { pos: changes.mapPos(a.pos), ...edit.next } : null;
    quietly(() =>
      view.dispatch({
        changes,
        effects: setActiveCell.of(next),
        ...(next ? {} : { selection: EditorSelection.cursor(changes.mapPos(edit.change.from)) }),
        userEvent: action === "deleteTable" ? "delete" : "input",
      }),
    );
    if (next) focusCell(false);
    else {
      cellFocused = false;
      view.focus();
    }
  };
  /** Goes to another cell of the table being edited, or past the last one. */
  const move = (to: "next" | "prev" | "up" | "down" | "tab") => {
    const at = active();
    const table = at && tableAt(view.state.doc.toString(), at.pos);
    if (!at || !table) return;
    const next =
      to === "next" || to === "tab"
        ? nextCell(table, at)
        : to === "prev"
          ? prevCell(table, at)
          : to === "up"
            ? at.row > 0 ? { row: at.row - 1, col: at.col } : null
            : at.row < table.rows.length ? { row: at.row + 1, col: at.col } : null;
    if (next) return openCell(at.pos, next.row, next.col, true);
    // Enter after the last cell goes on writing after the table; Tab adds a row.
    if (to === "next") leaveTable(true);
    else if (to === "tab") {
      tableAction("rowBelow");
      const now = active();
      if (now) openCell(now.pos, now.row, 0, true);
    }
  };
  const cellHandlers: CellHandlers = {
    open: (pos, row, col) => openCell(pos, row, col, false),
    input(el) {
      const a = active();
      const change = a && setCellAt(view.state.doc.toString(), a, el.value);
      if (change) quietly(() => view.dispatch({ changes: change, userEvent: "input.type" }));
    },
    keydown(e) {
      if (e.isComposing) return;
      // Alt+F10 goes to the table toolbar (as in other editors); Tab is taken for the next cell.
      if (e.altKey && e.key === "F10") {
        const button = document.querySelector<HTMLElement>("[data-table-bar] button:not(:disabled)");
        if (button) {
          e.preventDefault();
          button.focus();
        }
        return;
      }
      const key = e.key === "Tab" ? (e.shiftKey ? "prev" : "tab") : e.key === "Enter" ? "next" : e.key === "ArrowUp" ? "up" : e.key === "ArrowDown" ? "down" : e.key === "Escape" ? "escape" : null;
      if (!key) return;
      e.preventDefault();
      e.stopPropagation();
      if (key === "escape") leaveTable(true);
      else move(key);
    },
    focus: () => (cellFocused = true),
    blur(e) {
      // The editor itself redrawing the table: not the user leaving.
      if (busy) return;
      const el = e.target as HTMLInputElement;
      setTimeout(() => {
        const now = document.activeElement as HTMLElement | null;
        if (!active() || !document.hasFocus() || now?.closest(".cm-md-cell-input")) return;
        // The table toolbar or a sheet: the cell stays, without the focus.
        if (now?.closest(".sheet-layer, [data-table-bar]")) return void (cellFocused = false);
        // The table redrawn under the field (a photo finishing upload above it): the focus goes back.
        if (!el.isConnected) return focusCell(false);
        // Focus gone elsewhere (the text, another part of the page): editing ends.
        leaveTable();
      }, 0);
    },
  };
  const wopts: WidgetOptions = {
    ...opts,
    track: (pos, index) => keep({ pos, index }),
    cell: cellHandlers,
  };
  /** The cell last told to the app, to tell it only of changes. */
  let shownCell = "null";
  const apply = (change: { from: number; to: number; insert: string } | null) => {
    if (!change) return false;
    view.dispatch({ changes: change, userEvent: "input" });
    return true;
  };
  const view = new EditorView({
    parent: opts.parent,
    state: EditorState.create({
      doc: opts.doc,
      extensions: [
        ...(opts.styleNonce ? [EditorView.cspNonce.of(opts.styleNonce)] : []),
        history(),
        keymap.of([
          { key: "Enter", run: (v) => rich && enter(v) },
          { key: "Shift-Enter", run: lineBreak },
          { key: "Mod-b", run: (v) => (wrapSelection(v, "**", "**", ""), true) },
          { key: "Mod-i", run: (v) => (wrapSelection(v, "_", "_", ""), true) },
          // Heading levels as in Google Docs; H1 is the page title, so 2–5.
          ...[0, 2, 3, 4, 5].map((level) => ({ key: `Mod-Alt-${level}`, run: (v: EditorView) => (setHeading(v, level), true) })),
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        markdownLanguage,
        EditorView.lineWrapping,
        // In rich text mode, pasted plain text keeps its line breaks, and a
        // YouTube link pasted on a line of its own becomes the video shortcode.
        EditorView.clipboardInputFilter.of((text, state) => {
          if (!rich) return text;
          const { from, to } = state.selection.main;
          const doc = state.doc;
          // The line around the cursor, and enough of its neighbours to see if they are blank.
          const video = pastedVideo(text, doc.sliceString(Math.max(0, doc.lineAt(from).from - 2), from), doc.sliceString(to, Math.min(doc.length, doc.lineAt(to).to + 2)));
          return video ?? keepLineBreaks(text);
        }),
        placeholderExt(opts.placeholder),
        EditorView.contentAttributes.of({ autocapitalize: "sentences", autocorrect: "on", spellcheck: "true", "aria-multiline": "true" }),
        activeCell,
        live.of(opts.rich ? richExtensions(wopts) : []),
        lock.of(readOnlyExtensions(opts.readOnly ?? false)),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) for (const target of targets) target.pos = u.changes.mapPos(target.pos);
          if (u.docChanged && !u.transactions.some((t) => t.annotation(External))) opts.onChange(u.state.doc.toString());
          const a = u.state.field(activeCell);
          // The table redrawn under the field being typed in (a photo finishing upload above it): the focus goes back.
          if (a && u.docChanged && cellFocused && !busy && !document.activeElement?.classList.contains("cm-md-cell-input")) focusCell(false);
          if (a || u.startState.field(activeCell)) {
            const table = a && tableAt(u.state.doc.toString(), a.pos);
            const cell: TableCellState | null = a && table ? { target: { ...a }, info: cellInfo(table, a.row, a.col) } : null;
            const key = JSON.stringify(cell);
            if (key !== shownCell) {
              shownCell = key;
              opts.onTableCell?.(cell);
            }
          }
        }),
      ],
    }),
  });
  // Testing aid: with localStorage "alasin.debug" = "1", the editor is reachable as window.__alasinEditor.
  try {
    if (localStorage.getItem("alasin.debug") === "1") (window as unknown as { __alasinEditor?: EditorView }).__alasinEditor = view;
  } catch {
    // Storage unavailable.
  }
  return {
    view,
    setText(text) {
      const change = minimalChange(view.state.doc, text);
      if (change) view.dispatch({ changes: change, annotations: External.of(true) });
    },
    setRich(next) {
      rich = next;
      view.dispatch({ effects: [live.reconfigure(next ? richExtensions(wopts) : []), setActiveCell.of(null)] });
    },
    setReadOnly(ro) {
      quietly(() => view.dispatch({ effects: [lock.reconfigure(readOnlyExtensions(ro)), ...(ro ? [setActiveCell.of(null)] : [])] }));
    },
    wrap: (before, after, sample) => wrapSelection(view, before, after, sample),
    prefix: (p) => prefixLines(view, p),
    heading: (level) => setHeading(view, level),
    quote: () => toggleQuote(view),
    insertBlock: (text) => insertBlock(view, text),
    addImages: (target, images) => apply(addImagesAt(view.state.doc.toString(), opts.gallery, target.pos, images)),
    setImageTitle: (target, title) => void apply(setImageTitleAt(view.state.doc.toString(), opts.gallery, target, title)),
    insertTable() {
      leaveTable();
      const pos = insertBlock(view, newTableText());
      openCell(pos, 0, 0, true);
    },
    tableAction,
    wrapCell(before, after, sample) {
      const el = cellInput();
      if (!el || !active()) return false;
      const end = el.value.length;
      const r = wrapText(el.value, el.selectionStart ?? end, el.selectionEnd ?? end, before, after, sample);
      el.value = r.value;
      el.size = Math.max(6, r.value.length + 1);
      cellHandlers.input(el);
      el.focus();
      el.setSelectionRange(r.start, r.end);
      return true;
    },
    leaveTable: () => leaveTable(),
    focusCell: () => focusCell(false),
    destroy() {
      view.destroy();
    },
  };
}
