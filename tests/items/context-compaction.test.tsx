import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ContextCompaction, type ContextEntry } from "../../src/components/context-compaction";

const entries: ContextEntry[] = [{ id: "s", kind: "system", label: "Prompt", tokens: 2000 }, { id: "a", kind: "file", label: "a.ts", tokens: 60_000 }, { id: "b", kind: "tool", label: "Tests", tokens: 30_000 }, { id: "x", kind: "user", label: "Hi", tokens: NaN }];
it("measures the window, folds entries into the summary and says so", () => {
  const { rerender } = render(<ContextCompaction entries={entries} limit={100_000} compacting={["a"]} />);
  expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("92K of 100K tokens");
  expect(screen.getByRole("group", { name: "File: a.ts, 60K tokens, compacting" })).toBeTruthy();
  rerender(<ContextCompaction limit={100_000} entries={[entries[0], { id: "sum", kind: "summary", label: "So far", tokens: 5000, replaces: ["a", "b"], before: 90_000 }, entries[3]]} />);
  expect(screen.getByRole("status").textContent).toBe("Compacted 2 entries, from 90K to 5K tokens");
  const row = screen.getByRole("button", { name: "Summary: So far, 5K tokens, 2 entries that were 90K" });
  fireEvent.keyDown(screen.getByRole("group", { name: /User/ }), { key: "ArrowUp" });
  expect(document.activeElement).toBe(row);
  fireEvent.keyDown(row, { key: "Enter" });
  expect(screen.getByRole("dialog", { hidden: true }).textContent).toContain("a.ts60K");
});
