// SPDX-License-Identifier: MIT
//
// Markdown tables (GitHub's pipe tables) in the text: found with the Markdown
// parser, shown as a grid, and edited one cell, row or column at a time. Only
// what the user changes is rewritten: editing a cell changes that cell's text
// and nothing else in the table.

import { GFM, parser as markdownParser } from "@lezer/markdown";
import type { TextChange } from "./blocks";

const parser = markdownParser.configure(GFM);
type Tree = ReturnType<typeof parser.parse>;
type SyntaxNode = Tree["topNode"];

export type Align = "" | "left" | "center" | "right";

/** A stretch of the text between two pipes: its whole range, and its text without the spaces around it. */
export interface TableCell {
  /** The whole cell between its pipes, spaces included. */
  from: number;
  to: number;
  /** The cell's text as written (pipes still escaped), without the spaces around it. */
  text: string;
  /** Where that text starts and ends. */
  textFrom: number;
  textTo: number;
}

export interface TableLine {
  from: number;
  to: number;
  /** Spaces before the line's first character. */
  indent: string;
  cells: TableCell[];
}

export interface TableBlock {
  from: number;
  to: number;
  header: TableLine;
  delimiter: TableLine;
  /** The rows under the header. */
  rows: TableLine[];
  aligns: Align[];
  /** Columns, as the delimiter row has them. */
  cols: number;
}

/** A cell by its table (the table's start) and position. Row 0 is the header. */
export interface TableTarget {
  pos: number;
  row: number;
  col: number;
}

/** What the table toolbar needs to know about a cell. */
export interface TableCellInfo {
  row: number;
  col: number;
  /** Rows, the header included. */
  rows: number;
  cols: number;
  align: Align;
}

export type TableAction =
  | "rowAbove"
  | "rowBelow"
  | "rowUp"
  | "rowDown"
  | "deleteRow"
  | "colLeft"
  | "colRight"
  | "deleteCol"
  | "alignNone"
  | "alignLeft"
  | "alignCenter"
  | "alignRight"
  | "deleteTable";

/** The text's tree, for code that has none of its own (the editor passes CodeMirror's). */
export const parseMarkdown = (text: string): Tree => parser.parse(text);

/** The cells of one line of a table: split at the pipes that aren't escaped. */
function splitLine(text: string, from: number, to: number): TableLine {
  const line = text.slice(from, to);
  const indent = /^[ \t]*/.exec(line)![0];
  const pipes: number[] = [];
  for (let i = indent.length; i < line.length; i++) {
    if (line[i] === "\\") i++;
    else if (line[i] === "|") pipes.push(i);
  }
  const end = line.replace(/[ \t]+$/, "").length;
  const lead = pipes[0] === indent.length;
  const trail = pipes.length > 0 && pipes[pipes.length - 1] === end - 1 && !(lead && pipes.length === 1);
  const bounds = [lead ? pipes[0]! : indent.length - 1, ...pipes.slice(lead ? 1 : 0, trail ? -1 : undefined), trail ? pipes[pipes.length - 1]! : end];
  const cells: TableCell[] = [];
  for (let k = 0; k + 1 < bounds.length; k++) {
    const a = bounds[k]! + 1;
    const b = bounds[k + 1]!;
    const raw = line.slice(a, b);
    const start = a + (raw.length - raw.trimStart().length);
    const stop = b - (raw.length - raw.trimEnd().length);
    cells.push({ from: from + a, to: from + b, text: raw.trim(), textFrom: from + start, textTo: from + Math.max(start, stop) });
  }
  return { from, to, indent, cells };
}

function alignOf(spec: string): Align {
  const l = spec.startsWith(":");
  const r = spec.endsWith(":");
  return l && r ? "center" : l ? "left" : r ? "right" : "";
}

/**
 * The tables in the text. Only tables at the top level: one inside a quote or
 * a list item stays plain Markdown (its lines carry the quote's or list's marks).
 */
export function findTables(text: string, tree?: Tree): TableBlock[] {
  if (!text.includes("|")) return [];
  const out: TableBlock[] = [];
  const top = (tree ?? parseMarkdown(text)).topNode;
  for (let node: SyntaxNode | null = top.firstChild; node; node = node.nextSibling) {
    if (node.name !== "Table") continue;
    if (node.from > 0 && text[node.from - 1] !== "\n") continue;
    const lines: TableLine[] = [];
    for (let start = node.from; start <= node.to; ) {
      const nl = text.indexOf("\n", start);
      const end = nl === -1 || nl > node.to ? node.to : nl;
      lines.push(splitLine(text, start, end));
      start = end + 1;
    }
    if (lines.length < 2) continue;
    const [header, delimiter, ...rows] = lines as [TableLine, TableLine, ...TableLine[]];
    out.push({ from: node.from, to: node.to, header, delimiter, rows, aligns: delimiter.cells.map((c) => alignOf(c.text)), cols: delimiter.cells.length });
  }
  return out;
}

/** The table starting at `pos`, or undefined. */
export const tableAt = (text: string, pos: number, tree?: Tree) => findTables(text, tree).find((t) => t.from === pos);

/** The line of row `row` (0: the header). */
export const rowLine = (table: TableBlock, row: number): TableLine | undefined => (row === 0 ? table.header : table.rows[row - 1]);

/** A cell's text for editing: escaped pipes shown as pipes. */
export const cellValue = (raw: string) => raw.replace(/\\\|/g, "|");

/** Text written into a cell: one line, pipes escaped (also inside code, as GitHub's tables need). */
export function cellMarkdown(value: string): string {
  return value
    .replace(/\s*\n\s*/g, " ")
    .trim()
    .replace(/\\?\|/g, "\\|");
}

/** The cell's text for editing ("" for a cell the row doesn't have). */
export function cellText(table: TableBlock, row: number, col: number): string {
  return cellValue(rowLine(table, row)?.cells[col]?.text ?? "");
}

export function cellInfo(table: TableBlock, row: number, col: number): TableCellInfo {
  return { row, col, rows: table.rows.length + 1, cols: table.cols, align: table.aligns[col] ?? "" };
}

/** Sets one cell's text, changing only that cell. Null if the cell isn't there or nothing changes. */
export function setCellAt(text: string, target: TableTarget, value: string, tree?: Tree): TextChange | null {
  const table = tableAt(text, target.pos, tree);
  const line = table && rowLine(table, target.row);
  if (!table || !line || target.col < 0 || target.col >= table.cols) return null;
  const md = cellMarkdown(value);
  const cell = line.cells[target.col];
  if (cell) {
    if (md === cell.text) return null;
    // An empty cell gets its text between single spaces; otherwise the spaces stay as written.
    if (!cell.text) return { from: cell.from, to: cell.to, insert: ` ${md} ` };
    return { from: cell.textFrom, to: cell.textTo, insert: md };
  }
  if (!md) return null;
  // A row with fewer cells than columns: add the missing ones after the last.
  const raw = text.slice(line.from, line.to).replace(/[ \t]+$/, "");
  const last = line.cells[line.cells.length - 1];
  const trail = last ? text[last.to] === "|" : raw.trimEnd().endsWith("|");
  const missing = Array.from({ length: target.col - line.cells.length + 1 }, (_, k) => (k === target.col - line.cells.length ? md : ""));
  const at = line.from + raw.length;
  return { from: at, to: at, insert: trail ? missing.map((m) => ` ${m} |`).join("") : missing.map((m) => ` | ${m}`).join("") };
}

/** A line of cells as the editor writes it: pipes at both ends, one space inside. */
const lineText = (indent: string, cells: string[]) => `${indent}| ${cells.join(" | ")} |`;
const emptyRow = (indent: string, cols: number) => lineText(indent, Array.from({ length: cols }, () => ""));
const delimiterSpec: Record<Align, string> = { "": "---", left: ":---", center: ":---:", right: "---:" };

/** A new table: a header and one row, all cells empty. */
export function newTableText(cols = 2, rows = 1): string {
  return [emptyRow("", cols), lineText("", Array.from({ length: cols }, () => "---")), ...Array.from({ length: rows }, () => emptyRow("", cols))].join("\n");
}

/** Rewrites every line of the table with `edit` applied to its cells (padded to the columns first). */
function rewriteColumns(table: TableBlock, edit: (cells: string[], delimiter: boolean) => string[]): TextChange {
  const lines = [table.header, table.delimiter, ...table.rows].map((line) => {
    const cells = line.cells.map((c) => c.text);
    while (cells.length < table.cols) cells.push("");
    return lineText(line.indent, edit(cells, line === table.delimiter));
  });
  return { from: table.from, to: table.to, insert: lines.join("\n") };
}

/** The result of a row or column action: the text change, and the cell to go on editing (null: none, the table is gone). */
export interface TableEdit {
  change: TextChange;
  next: { row: number; col: number } | null;
}

/** Adds, moves or removes a row or column, or sets a column's alignment. Null if it can't be done there. */
export function tableActionAt(text: string, target: TableTarget, action: TableAction, tree?: Tree): TableEdit | null {
  const table = tableAt(text, target.pos, tree);
  if (!table) return null;
  const { row, col } = target;
  const line = rowLine(table, row);
  if (!line || col < 0 || col >= table.cols) return null;
  const indent = table.header.indent;
  switch (action) {
    case "rowAbove":
      if (row === 0) return null;
      return { change: { from: line.from, to: line.from, insert: `${emptyRow(indent, table.cols)}\n` }, next: { row, col } };
    case "rowBelow": {
      const after = row === 0 ? table.delimiter : line;
      return { change: { from: after.to, to: after.to, insert: `\n${emptyRow(indent, table.cols)}` }, next: { row: row + 1, col } };
    }
    case "rowUp":
    case "rowDown": {
      const other = rowLine(table, action === "rowUp" ? row - 1 : row + 1);
      if (row === 0 || !other || other === table.header) return null;
      const [a, b] = action === "rowUp" ? [other, line] : [line, other];
      const insert = `${text.slice(b.from, b.to)}\n${text.slice(a.from, a.to)}`;
      return { change: { from: a.from, to: b.to, insert }, next: { row: action === "rowUp" ? row - 1 : row + 1, col } };
    }
    case "deleteRow":
      if (row === 0) return null;
      // Go on in the row that takes its place, or the one above after the last.
      return { change: { from: line.from - 1, to: line.to, insert: "" }, next: { row: Math.min(row, table.rows.length - 1), col } };
    case "colLeft":
    case "colRight": {
      const at = action === "colLeft" ? col : col + 1;
      return { change: rewriteColumns(table, (cells, d) => [...cells.slice(0, at), d ? "---" : "", ...cells.slice(at)]), next: { row, col: at } };
    }
    case "deleteCol":
      if (table.cols < 2) return null;
      return { change: rewriteColumns(table, (cells) => cells.filter((_, k) => k !== col)), next: { row, col: Math.min(col, table.cols - 2) } };
    case "alignNone":
    case "alignLeft":
    case "alignCenter":
    case "alignRight": {
      const align = ({ alignNone: "", alignLeft: "left", alignCenter: "center", alignRight: "right" } as const)[action];
      const cell = table.delimiter.cells[col]!;
      if (table.aligns[col] === align) return null;
      return { change: { from: cell.textFrom, to: cell.textTo, insert: delimiterSpec[align] }, next: { row, col } };
    }
    case "deleteTable": {
      // The table and one blank line around it.
      let from = table.from;
      let to = table.to;
      if (text.slice(to, to + 2) === "\n\n") to += 2;
      else if (text[to] === "\n") to += 1;
      else if (from >= 2 && text.slice(from - 2, from) === "\n\n") from -= 2;
      return { change: { from, to, insert: "" }, next: null };
    }
  }
}

/** The cell after `target`, row by row (null after the last). */
export function nextCell(table: TableBlock, target: TableTarget): { row: number; col: number } | null {
  if (target.col + 1 < table.cols) return { row: target.row, col: target.col + 1 };
  if (target.row + 1 <= table.rows.length) return { row: target.row + 1, col: 0 };
  return null;
}

/** The cell before `target`, row by row (null before the first). */
export function prevCell(table: TableBlock, target: TableTarget): { row: number; col: number } | null {
  if (target.col > 0) return { row: target.row, col: target.col - 1 };
  if (target.row > 0) return { row: target.row - 1, col: table.cols - 1 };
  return null;
}

/** A cell's text with the selection wrapped in markers (or a sample text, selected, where nothing is selected). */
export function wrapText(value: string, start: number, end: number, before: string, after: string, sample: string): { value: string; start: number; end: number } {
  const text = value.slice(start, end) || sample;
  const from = start + before.length;
  return { value: value.slice(0, start) + before + text + after + value.slice(end), start: from, end: from + text.length };
}

// ---------- Cell text as shown ----------

export type Mark = "strong" | "em" | "code" | "strike" | "link";
export type Run = { text: string; marks: Mark[] } | { br: true };

const MARKS: Record<string, Mark> = { StrongEmphasis: "strong", Emphasis: "em", Strikethrough: "strike", InlineCode: "code", Link: "link", URL: "link" };
/** Syntax that isn't shown: the markers around formatting, and a link's address. */
const HIDDEN = new Set(["EmphasisMark", "CodeMark", "StrikethroughMark", "LinkMark", "LinkTitle", "LinkLabel"]);

/**
 * A cell's text as runs of plain text with their formatting (bold, italic,
 * code, strikethrough, links), the Markdown markers left out. Everything is
 * text: HTML in a cell shows as written, except <br> as a line break.
 */
export function cellRuns(raw: string): Run[] {
  const runs: Run[] = [];
  const push = (text: string, marks: Mark[]) => {
    if (!text) return;
    const prev = runs[runs.length - 1];
    if (prev && "text" in prev && prev.marks.join() === marks.join()) prev.text += text;
    else runs.push({ text, marks });
  };
  const walk = (node: SyntaxNode, marks: Mark[]) => {
    const name = node.name;
    if (HIDDEN.has(name)) return;
    if (name === "URL" && (node.parent?.name === "Link" || node.parent?.name === "Image")) return;
    if (name === "Escape") return push(raw.slice(node.from + 1, node.to), marks);
    if (name === "HTMLTag" && /^<br\s*\/?>$/i.test(raw.slice(node.from, node.to))) return void runs.push({ br: true });
    const mark = MARKS[name];
    const inner = mark && !marks.includes(mark) ? [...marks, mark] : marks;
    let pos = node.from;
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (name === "InlineCode" && child.name !== "CodeMark") continue;
      push(cellValue(raw.slice(pos, child.from)), inner);
      walk(child, inner);
      pos = child.to;
    }
    push(cellValue(raw.slice(pos, node.to)), inner);
  };
  const top = parseMarkdown(raw).topNode;
  for (let block = top.firstChild; block; block = block.nextSibling) walk(block, []);
  return runs;
}
