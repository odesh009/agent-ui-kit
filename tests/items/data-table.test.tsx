import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataTable, type DataColumn } from "../../src/components/data-table";

const columns: DataColumn[] = [{ key: "name", label: "Name", type: "title" }, { key: "n", label: "Count", type: "number" }];
const rows = [{ id: "1", name: "Beta", n: 1200 }, { id: "2", name: "Alpha", n: null }, { id: "3", name: "Gamma", n: -5 }];
const setup = (props = {}) => {
  const onRowsChange = vi.fn();
  const { container } = render(<DataTable title="Things" columns={columns} rows={rows} onRowsChange={onRowsChange} {...props} />);
  const cell = (r: number, c: number) => container.querySelector<HTMLElement>(`[data-cell="${r}:${c}"]`)!;
  const key = (k: string, more = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...more });
  return { onRowsChange, cell, key, texts: (c: number) => [0, 1, 2].map((r) => cell(r, c)?.querySelector(".ax-cut")?.textContent ?? "") };
};
it("types into a cell, saves with Enter, moves down and undoes", () => {
  const { onRowsChange, cell, key } = setup();
  cell(0, 1).focus();
  fireEvent.pointerDown(cell(0, 1), { button: 0 });
  key("4");
  fireEvent.change(document.activeElement!, { target: { value: "4,200" } });
  key("Enter");
  expect(onRowsChange.mock.calls[0][0][0].n).toBe(4200);
  expect(document.activeElement).toBe(cell(1, 1));
  key("z", { metaKey: true });
  expect(onRowsChange.mock.calls[1][0]).toEqual(rows);
  key("z", { metaKey: true, shiftKey: true });
  expect(cell(0, 1).textContent).toBe("4,200");
});
it("copies a range as quoted text and pastes a block that adds rows", () => {
  const { onRowsChange, cell, key } = setup({ rows: [{ id: "1", name: 'A "b"', n: 1 }, rows[1], rows[2]] });
  fireEvent.pointerDown(cell(0, 0), { button: 0 });
  key("ArrowRight", { shiftKey: true });
  key("ArrowDown", { shiftKey: true });
  const setData = vi.fn();
  fireEvent.copy(document.activeElement!, { clipboardData: { setData } });
  expect(setData).toHaveBeenCalledWith("text/plain", '"A ""b"""\t1\nAlpha\t');
  fireEvent.pointerDown(cell(2, 0), { button: 0 });
  fireEvent.paste(document.activeElement!, { clipboardData: { getData: () => 'One\t−7\r\n"Two\nlines"\t$1,000\r\n' } });
  const next = onRowsChange.mock.calls[0][0];
  expect(next.slice(2).map((r: any) => [r.name, r.n])).toEqual([["One", -7], ["Two\nlines", 1000]]);
});
it("sorts with empty cells last, and stays read-only without editable", () => {
  const { onRowsChange, texts, cell, key } = setup({ editable: false });
  fireEvent.click(screen.getByRole("button", { name: "Count" }));
  expect(texts(1)).toEqual(["−5", "1,200", ""]);
  fireEvent.click(screen.getByRole("button", { name: "Count" }));
  expect(texts(0)).toEqual(["Beta", "Gamma", "Alpha"]);
  expect(screen.getByRole("columnheader", { name: "Count" }).getAttribute("aria-sort")).toBe("descending");
  fireEvent.pointerDown(cell(0, 0), { button: 0 });
  key("Delete");
  key("x");
  expect(onRowsChange).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Add row" })).toBeNull();
});
