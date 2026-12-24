import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell, ArtifactView, useWorkArea, type ShellArtifact } from "../../src/screens/app-shell";
import { adjustFormula, cleanHtml, evaluateSheet, formatCell, FormulaError, fromTsv, shiftFormula, toTsv } from "../../src/lib/artifacts";
import { ShellResizer } from "../../src/lib/shell";

vi.setConfig({ testTimeout: 30_000 });

const run = (formula: string, table: string[][] = []) => { const v = evaluateSheet([...table, [formula]])(table.length, 0); return v instanceof FormulaError ? v.code : v; };
const data = [["Name", "Sum"], ["a", "10"], ["b", "$1,200"], ["c", "50%"], ["d", ""]];

describe("formulas", () => {
  it("follows the order of operations", () => {
    expect(run("=1+2*3")).toBe(7);
    expect(run("=(1+2)*3")).toBe(9);
    expect(run("=-2^2")).toBe(4);
    expect(run("=2^3^2")).toBe(64);
    expect(run("=50%*8")).toBe(4);
    expect(run('="a"&1+1&"b"')).toBe("a2b");
    expect(run('="A"="a"')).toBe(true);
    expect(run("=10-4-3")).toBe(3);
  });
  it("knows its functions", () => {
    expect(run("=SUM(B2:B5)", data)).toBe(1210.5);
    expect(run("=SUM(B1:B2,5)", data)).toBe(15);
    expect(run("=AVERAGE(B2:B3)", data)).toBe(605);
    expect(run("=MIN(B2:B5)", data)).toBe(0.5);
    expect(run("=MAX(B2:B5)", data)).toBe(1200);
    expect(run("=COUNT(A1:B5)", data)).toBe(3);
    expect(run("=COUNTA(B1:B5)", data)).toBe(4);
    expect(run('=IF(B2>5,"high","low")', data)).toBe("high");
    expect(run("=IF(FALSE,1/0,2)")).toBe(2);
    expect(run("=ROUND(2.345,2)")).toBe(2.35);
    expect(run("=ROUND(-1.5)")).toBe(-2);
    expect(run("=ROUND(1234,-2)")).toBe(1200);
    expect(run("=MOD(-3,5)")).toBe(2);
    expect(run('=SUMIF(A2:A5,"b",B2:B5)', data)).toBe(1200);
    expect(run('=COUNTIF(B2:B5,">=10")', data)).toBe(2);
    expect(run("=IFERROR(1/0,7)")).toBe(7);
    expect(run("=MEDIAN(1,9,4)")).toBe(4);
  });
  it("names what is wrong", () => {
    expect(run("=1/0")).toBe("#DIV/0!");
    expect(run("=NOPE(1)")).toBe("#NAME?");
    expect(run('="x"+1')).toBe("#VALUE!");
    expect(run("=A1")).toBe("#CYCLE!");
    expect(run("=SUM(1")).toBe("#ERROR!");
    expect(run("=AVERAGE(A2:A3)", data)).toBe("#DIV/0!");
    expect(run("=constructor(1)")).toBe("#NAME?");
    const loop = evaluateSheet([["=B1", "=A1", "=A1+1"]]);
    expect((loop(0, 2) as FormulaError).code).toBe("#CYCLE!");
  });
  it("moves references with a copy and with rows and columns", () => {
    expect(shiftFormula('=A1+$B$2+C$3&"A1"', 1, 1)).toBe('=B2+$B$2+D$3&"A1"');
    expect(shiftFormula("=A1", -1, 0)).toBe("=#REF!");
    expect(run("=#REF!+1")).toBe("#REF!");
    expect(adjustFormula("=SUM(A2:A4)+A5", "row", 2, 1)).toBe("=SUM(A2:A5)+A6");
    expect(adjustFormula("=SUM(A2:A4)+A3", "row", 2, -1)).toBe("=SUM(A2:A3)+#REF!");
    expect(adjustFormula("=B1", "col", 0, -1)).toBe("=A1");
  });
  it("formats, and reads tab-separated text", () => {
    expect(formatCell(0.125, "percent")).toBe("12.5%");
    expect(formatCell(1234.5, "currency")).toBe("$1,234.50");
    expect(formatCell(0.1 + 0.2)).toBe("0.3");
    expect(fromTsv('a\t"b\nc"\r\n\t"say ""hi"""\n')).toEqual([["a", "b\nc"], ["", 'say "hi"']]);
    const rows = [["x\ty", ""], ["1", 'q"']];
    expect(fromTsv(toTsv(rows))).toEqual(rows);
  });
});

it("drops scripts and handlers from written HTML", () => {
  expect(cleanHtml('<p onclick="x()">Hi <b>there</b><script>x()</script><img src=x onerror=x()><a href="javascript:x()">a</a></p>')).toBe("<p>Hi <b>there</b><a>a</a></p>");
});

function Sheet({ start, seen }: { start: string[][]; seen: (table: string[][]) => void }) {
  const [artifact, set] = useState<ShellArtifact>({ table: start });
  return <ArtifactView name="a.csv" artifact={artifact} onChange={(a) => { set(a); seen(a.table!); }} />;
}
it("sheet: types, moves, pastes, clears, undoes and redoes", () => {
  const seen = vi.fn();
  render(<Sheet start={[["1", "2"], ["=A1+B1"]]} seen={seen} />);
  const grid = screen.getByRole("grid");
  const cell = (name: number) => grid.querySelectorAll("[role=gridcell]")[name];
  expect(cell(8).textContent).toBe("3");
  fireEvent.keyDown(grid, { key: "5" });
  fireEvent.change(grid.querySelector("input")!, { target: { value: "50" } });
  fireEvent.keyDown(grid.querySelector("input")!, { key: "Enter" });
  expect(cell(8).textContent).toBe("52");
  expect(cell(8).getAttribute("aria-selected")).toBe("true");
  // A copied formula moves its references
  const clipboard = { data: "", setData(_: string, v: string) { this.data = v; }, getData() { return this.data; } };
  fireEvent.copy(grid, { clipboardData: clipboard });
  expect(clipboard.data).toBe("52");
  fireEvent.keyDown(grid, { key: "ArrowRight" });
  fireEvent.paste(grid, { clipboardData: clipboard });
  expect(seen).toHaveBeenLastCalledWith([["50", "2"], ["=A1+B1", "=B1+C1"]]);
  fireEvent.keyDown(grid, { key: "Delete" });
  expect(cell(9).textContent).toBe("");
  for (let i = 0; i < 3; i++) fireEvent.keyDown(grid, { key: "z", metaKey: true });
  expect(cell(8).textContent).toBe("3");
  fireEvent.keyDown(grid, { key: "z", metaKey: true, shiftKey: true });
  expect(cell(8).textContent).toBe("52");
});

it("folder: opens, renames and moves to trash", () => {
  const change = vi.fn(), open = vi.fn();
  const files = ["a.md", { name: "Sub", files: ["b.csv"] }];
  render(<ArtifactView name="Files" artifact={{ files }} onChange={change} onOpen={open} />);
  const list = screen.getByRole("listbox");
  fireEvent.keyDown(list, { key: "Enter" });
  expect(open).toHaveBeenCalledWith("a.md", "Files");
  fireEvent.keyDown(list, { key: "s" });
  fireEvent.keyDown(list, { key: "Enter" });
  fireEvent.keyDown(list, { key: "Backspace", metaKey: true });
  expect(change).toHaveBeenLastCalledWith({ files: ["a.md", { name: "Sub", files: [] }] });
});

describe("work area", () => {
  const options = { tabs: [{ id: "one", title: "One", content: "First" }, { id: "two", title: "Two", content: "Second" }, { artifact: "x.ts" }], artifacts: { "x.ts": { code: "1" }, "y.ts": { code: "2" } } };
  const names = () => screen.queryAllByRole("tab").map((t) => `${t.getAttribute("aria-selected") === "true" ? "*" : ""}${t.title}`);
  it("moves, closes and reopens tabs from the keyboard", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
    render(<AppShell workArea={options} />);
    expect(names()).toEqual(["*One", "Two", "x.ts"]);
    act(() => screen.getByRole("tab", { name: "One" }).focus());
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Two" }));
    expect(screen.getByRole("tabpanel").textContent).toBe("Second");
    fireEvent.keyDown(document.activeElement!, { key: "Delete" });
    expect(names()).toEqual(["One", "*x.ts"]);
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "x.ts" }));
    fireEvent.click(screen.getByRole("button", { name: "New tab" }));
    expect(names()).toEqual(["One", "x.ts", "*New tab"]);
    for (let i = 0; i < 3; i++) fireEvent.keyDown(document.activeElement!, { key: "Backspace" });
    act(() => { vi.advanceTimersByTime(50); });
    expect(names()).toEqual([]);
    const reopen = screen.getByRole("button", { name: "Open Workspace" });
    expect(document.activeElement).toBe(reopen);
    fireEvent.click(reopen);
    expect(names()).toEqual(["*One", "Two", "x.ts"]);
    vi.useRealTimers();
  });
  it("keeps the changes of an artifact after its tab closed", () => {
    let area!: ReturnType<typeof useWorkArea>;
    const opened = vi.fn();
    function Screen() { area = useWorkArea({ ...options, onOpenArtifact: opened }); return <AppShell workArea={area} />; }
    render(<Screen />);
    act(() => area.open("y.ts", "Task"));
    expect(opened).toHaveBeenCalledWith("y.ts", "Task");
    expect(names().at(-1)).toBe("*y.ts");
    act(() => area.change("y.ts", { code: "3" }));
    act(() => area.close("file:y.ts"));
    expect(area.artifact("y.ts")).toEqual({ code: "3" });
    act(() => area.show("one"));
    expect(names()[0]).toBe("*One");
  });
});

it("resizers: arrows, Shift, Home, End and double-click", () => {
  render(<AppShell workArea={{}} sidebarWidth={{ default: 270, min: 200, max: 400 }} />);
  const side = screen.getByRole("separator", { name: "Resize sidebar" });
  const now = () => side.getAttribute("aria-valuenow");
  fireEvent.keyDown(side, { key: "ArrowRight" }); expect(now()).toBe("278");
  fireEvent.keyDown(side, { key: "ArrowLeft", shiftKey: true }); expect(now()).toBe("238");
  fireEvent.keyDown(side, { key: "Home" }); expect(now()).toBe("200");
  fireEvent.keyDown(side, { key: "End" }); expect(now()).toBe("400");
  fireEvent.doubleClick(side); expect(now()).toBe("270");
  const panel = screen.getByRole("separator", { name: "Resize Workspace" });
  fireEvent.keyDown(panel, { key: "ArrowLeft" });
  expect(panel.getAttribute("aria-valuenow")).toBe("368");
});
it("resizer drags between its limits", () => {
  const change = vi.fn();
  render(<ShellResizer label="Edge" value={300} min={200} max={400} initial={300} side="left" onChange={change} />);
  const edge = screen.getByRole("separator");
  fireEvent.pointerDown(edge, { clientX: 100, button: 0 });
  fireEvent.pointerMove(edge, { clientX: 60 }); expect(change).toHaveBeenLastCalledWith(340);
  fireEvent.pointerMove(edge, { clientX: -900 }); expect(change).toHaveBeenLastCalledWith(400);
  fireEvent.pointerUp(edge); change.mockClear();
  fireEvent.pointerMove(edge, { clientX: 10 }); expect(change).not.toHaveBeenCalled();
});

it("chats: pins and archives from the sidebar", () => {
  const change = vi.fn();
  render(<AppShell projects={["P"]} chats={[{ id: "a", title: "Alpha", folder: "P" }, { id: "b", title: "Beta" }]} onChatsChange={change} />);
  fireEvent.click(screen.getByRole("button", { name: "Pin Alpha" }));
  expect(change).toHaveBeenLastCalledWith([{ id: "a", title: "Alpha", folder: "P", pinned: true }, { id: "b", title: "Beta" }]);
  expect(screen.getByRole("button", { name: "Unpin Alpha" })).toBeTruthy();
});
