// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import type { TextChange } from "../../src/web/editor/blocks";
import { newDraft, parseDraft, prepareSave } from "../../src/web/lib/draft-model";
import type { SiteSettings } from "../../src/web/lib/site-types";
import {
  cellInfo,
  cellMarkdown,
  cellRuns,
  cellText,
  findTables,
  newTableText,
  nextCell,
  prevCell,
  setCellAt,
  type TableAction,
  tableActionAt,
  wrapText,
} from "../../src/web/editor/tables";

const apply = (text: string, c: TextChange | null | undefined) => (c ? text.slice(0, c.from) + c.insert + text.slice(c.to) : text);

const TABLE = `| Name   | Value |  Note  |
|:-------|------:|:------:|
| alpha  |  1    | \`a\\|b\` |
| beta   |       |
`;
const TEXT = `Intro

${TABLE}
Outro
`;
const POS = TEXT.indexOf("| Name");

const act = (text: string, row: number, col: number, action: TableAction) => tableActionAt(text, { pos: POS, row, col }, action);

describe("editor tables", () => {
  it("finds a table with its cells, alignments and columns", () => {
    const [t] = findTables(TEXT);
    expect(t!.from).toBe(POS);
    expect(TEXT.slice(t!.from, t!.to)).toBe(TABLE.trimEnd());
    expect(t!.cols).toBe(3);
    expect(t!.aligns).toEqual(["left", "right", "center"]);
    expect(t!.header.cells.map((c) => c.text)).toEqual(["Name", "Value", "Note"]);
    expect(t!.rows[0]!.cells.map((c) => c.text)).toEqual(["alpha", "1", "`a\\|b`"]);
    // An empty cell, and a row with fewer cells than columns.
    expect(t!.rows[1]!.cells.map((c) => c.text)).toEqual(["beta", ""]);
    expect(cellText(t!, 1, 2)).toBe("`a|b`");
    expect(cellText(t!, 2, 2)).toBe("");
    expect(cellInfo(t!, 2, 1)).toEqual({ row: 2, col: 1, rows: 3, cols: 3, align: "right" });
  });

  it("finds tables without pipes at the ends, and not inside code blocks or quotes", () => {
    const text = "A | B\n--|--\n1 | 2\n\n```\n| x | y |\n|---|---|\n```\n\n> | q | r |\n> |---|---|\n";
    const tables = findTables(text);
    expect(tables).toHaveLength(1);
    expect(tables[0]!.header.cells.map((c) => c.text)).toEqual(["A", "B"]);
    expect(tables[0]!.rows[0]!.cells.map((c) => c.text)).toEqual(["1", "2"]);
    expect(findTables("No | table here\n")).toEqual([]);
  });

  it("changes only the edited cell, keeping the spaces as written", () => {
    expect(apply(TEXT, setCellAt(TEXT, { pos: POS, row: 1, col: 0 }, "gamma"))).toBe(TEXT.replace("| alpha  |", "| gamma  |"));
    expect(apply(TEXT, setCellAt(TEXT, { pos: POS, row: 0, col: 1 }, "Amount"))).toBe(TEXT.replace("| Value |", "| Amount |"));
    // An empty cell gets its text between single spaces.
    expect(apply(TEXT, setCellAt(TEXT, { pos: POS, row: 2, col: 1 }, "2"))).toBe(TEXT.replace("| beta   |       |", "| beta   | 2 |"));
    // A missing cell is added at the end of the row.
    expect(apply(TEXT, setCellAt(TEXT, { pos: POS, row: 2, col: 2 }, "new"))).toBe(TEXT.replace("| beta   |       |", "| beta   |       | new |"));
    expect(setCellAt(TEXT, { pos: POS, row: 1, col: 0 }, "alpha")).toBeNull();
    expect(setCellAt(TEXT, { pos: POS, row: 9, col: 0 }, "x")).toBeNull();
    expect(setCellAt(TEXT, { pos: POS + 1, row: 1, col: 0 }, "x")).toBeNull();
  });

  it("adds missing cells to a row without pipes at the ends", () => {
    const text = "A | B | C\n--|--|--\n1\n";
    expect(apply(text, setCellAt(text, { pos: 0, row: 1, col: 2 }, "3"))).toBe("A | B | C\n--|--|--\n1 |  | 3\n");
  });

  it("escapes pipes written into a cell, also inside code", () => {
    expect(cellMarkdown("a | b")).toBe("a \\| b");
    expect(cellMarkdown("`x|y`")).toBe("`x\\|y`");
    expect(cellMarkdown("already \\| escaped")).toBe("already \\| escaped");
    expect(cellMarkdown(" two\nlines ")).toBe("two lines");
    // Shown unescaped, written back as it was.
    const [t] = findTables(TEXT);
    expect(cellMarkdown(cellText(t!, 1, 2))).toBe(t!.rows[0]!.cells[2]!.text);
    expect(setCellAt(TEXT, { pos: POS, row: 1, col: 2 }, "`a|b`")).toBeNull();
  });

  it("adds, moves and deletes rows", () => {
    const below = apply(TEXT, act(TEXT, 1, 0, "rowBelow")!.change);
    expect(below).toContain("| alpha  |  1    | `a\\|b` |\n|  |  |  |\n| beta");
    expect(act(TEXT, 1, 0, "rowBelow")!.next).toEqual({ row: 2, col: 0 });
    const underHeader = apply(TEXT, act(TEXT, 0, 1, "rowBelow")!.change);
    expect(underHeader).toContain("|:------:|\n|  |  |  |\n| alpha");
    expect(apply(TEXT, act(TEXT, 2, 0, "rowAbove")!.change)).toContain("`a\\|b` |\n|  |  |  |\n| beta");
    expect(act(TEXT, 0, 0, "rowAbove")).toBeNull();
    const down = apply(TEXT, act(TEXT, 1, 0, "rowDown")!.change);
    expect(down).toContain("|:------:|\n| beta   |       |\n| alpha  |");
    expect(apply(TEXT, act(TEXT, 2, 0, "rowUp")!.change)).toBe(down);
    expect(act(TEXT, 1, 0, "rowUp")).toBeNull();
    expect(act(TEXT, 2, 0, "rowDown")).toBeNull();
    expect(apply(TEXT, act(TEXT, 2, 0, "deleteRow")!.change)).toBe(TEXT.replace("\n| beta   |       |", ""));
    expect(act(TEXT, 0, 0, "deleteRow")).toBeNull();
    // Editing goes on in the row that took its place, or the one above after the last.
    expect(act(TEXT, 1, 2, "deleteRow")!.next).toEqual({ row: 1, col: 2 });
    expect(act(TEXT, 2, 1, "deleteRow")!.next).toEqual({ row: 1, col: 1 });
    // Every row of the result is still a table row.
    expect(findTables(below)[0]!.rows).toHaveLength(3);
  });

  it("adds and deletes columns in every row, and sets alignment", () => {
    const right = apply(TEXT, act(TEXT, 1, 0, "colRight")!.change);
    const [t] = findTables(right);
    expect(t!.cols).toBe(4);
    expect(t!.header.cells.map((c) => c.text)).toEqual(["Name", "", "Value", "Note"]);
    expect(t!.aligns).toEqual(["left", "", "right", "center"]);
    expect(t!.rows[1]!.cells.map((c) => c.text)).toEqual(["beta", "", "", ""]);
    expect(act(TEXT, 1, 0, "colRight")!.next).toEqual({ row: 1, col: 1 });
    expect(findTables(apply(TEXT, act(TEXT, 0, 0, "colLeft")!.change))[0]!.header.cells.map((c) => c.text)).toEqual(["", "Name", "Value", "Note"]);
    const del = findTables(apply(TEXT, act(TEXT, 1, 1, "deleteCol")!.change))[0]!;
    expect(del.header.cells.map((c) => c.text)).toEqual(["Name", "Note"]);
    expect(del.rows[0]!.cells.map((c) => c.text)).toEqual(["alpha", "`a\\|b`"]);
    expect(act(TEXT, 1, 1, "deleteCol")!.next).toEqual({ row: 1, col: 1 });
    expect(act(TEXT, 1, 2, "deleteCol")!.next).toEqual({ row: 1, col: 1 });
    const one = "| a |\n|---|\n| b |\n";
    expect(tableActionAt(one, { pos: 0, row: 0, col: 0 }, "deleteCol")).toBeNull();
    expect(apply(TEXT, act(TEXT, 0, 1, "alignCenter")!.change)).toContain("|:-------|:---:|:------:|");
    expect(apply(TEXT, act(TEXT, 0, 0, "alignNone")!.change)).toContain("|---|------:|");
    expect(act(TEXT, 0, 1, "alignRight")).toBeNull();
  });

  it("deletes the whole table with the blank line after it", () => {
    expect(apply(TEXT, act(TEXT, 1, 0, "deleteTable")!.change)).toBe("Intro\n\nOutro\n");
  });

  it("inserts a new table that parses as one", () => {
    const text = newTableText();
    expect(text).toBe("|  |  |\n| --- | --- |\n|  |  |");
    const [t] = findTables(text);
    expect(t!.cols).toBe(2);
    expect(t!.rows).toHaveLength(1);
    expect(apply(text, setCellAt(text, { pos: 0, row: 0, col: 0 }, "Name"))).toBe("| Name |  |\n| --- | --- |\n|  |  |");
  });

  it("goes to the next cell row by row", () => {
    const [t] = findTables(TEXT);
    expect(nextCell(t!, { pos: POS, row: 0, col: 2 })).toEqual({ row: 1, col: 0 });
    expect(nextCell(t!, { pos: POS, row: 1, col: 1 })).toEqual({ row: 1, col: 2 });
    expect(nextCell(t!, { pos: POS, row: 2, col: 2 })).toBeNull();
  });

  it("goes to the previous cell row by row", () => {
    const [t] = findTables(TEXT);
    expect(prevCell(t!, { pos: POS, row: 1, col: 0 })).toEqual({ row: 0, col: 2 });
    expect(prevCell(t!, { pos: POS, row: 1, col: 2 })).toEqual({ row: 1, col: 1 });
    expect(prevCell(t!, { pos: POS, row: 0, col: 0 })).toBeNull();
  });

  it("wraps a cell's selection in markers", () => {
    expect(wrapText("one two", 4, 7, "**", "**", "text")).toEqual({ value: "one **two**", start: 6, end: 9 });
    expect(wrapText("one ", 4, 4, "[", "](https://)", "text")).toEqual({ value: "one [text](https://)", start: 5, end: 9 });
  });

  it("shows a cell's formatting without its markers", () => {
    expect(cellRuns("**bold** and _em_")).toEqual([
      { text: "bold", marks: ["strong"] },
      { text: " and ", marks: [] },
      { text: "em", marks: ["em"] },
    ]);
    expect(cellRuns("[site](https://example.com) `a\\|b` ~~old~~")).toEqual([
      { text: "site", marks: ["link"] },
      { text: " ", marks: [] },
      { text: "a|b", marks: ["code"] },
      { text: " ", marks: [] },
      { text: "old", marks: ["strike"] },
    ]);
    expect(cellRuns("one<br>two")).toEqual([{ text: "one", marks: [] }, { br: true }, { text: "two", marks: [] }]);
    expect(cellRuns("a \\| b")).toEqual([{ text: "a | b", marks: [] }]);
  });

  it("shows HTML in a cell as text", () => {
    const runs = cellRuns('<img src=x onerror="alert(1)"> <script>alert(2)</script>');
    expect(runs.every((r) => "text" in r)).toBe(true);
    expect(runs.map((r) => ("text" in r ? r.text : "")).join("")).toBe('<img src=x onerror="alert(1)"> <script>alert(2)</script>');
  });

  it("saves tables unchanged, also new and edited ones", () => {
    const site = { coverField: "image", frontMatterFormat: "yaml", authorField: "author", authorIdField: "author_id", author: "Octo", login: "octo", users: [] } as unknown as SiteSettings;
    const edited = apply(TEXT, act(TEXT, 1, 0, "rowBelow")!.change);
    const body = `${edited}\nA | B\n--|--\n1 |\n\n${newTableText()}\n\n| x \\| y | \`p\\|q\` |\n|---|---|\n|  | - |`;
    const doc = newDraft("01J0000000000000000000000A", site, new Date("2026-10-15T11:05:30Z"));
    doc.form.body = body;
    // A new draft: every line is new, so the save-time tidying looks at all of them.
    const saved = prepareSave(doc, site, { rich: true, saved: null });
    expect(saved.body).toBe(body);
    expect(parseDraft(saved.content, site)!.form.body.trim()).toBe(body.trim());
    expect(findTables(saved.body)).toHaveLength(4);
  });
});
