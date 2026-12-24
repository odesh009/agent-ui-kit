import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CommitTrail, type TrailCommit } from "../../src/components/commit-trail";

const commits: TrailCommit[] = [
  { id: "p", message: "Retry webhooks", author: { name: "Claude", agent: true }, pending: true },
  { id: "m", message: "Merge `pdf` into `main`", author: { name: "Tom" }, commits: [{ id: "s", message: "Embed fonts", author: { name: "Tom" }, coAuthor: { name: "Claude" } }] },
  { id: "f", message: "Fix `a.ts`", author: { name: "Kai" }, time: "last week" },
];
it("walks the rows, into a merge's own commits once it is unfolded, and back with Escape", () => {
  const onOpenChange = vi.fn();
  render(<CommitTrail commits={commits} onOpenChange={onOpenChange} />);
  const merge = screen.getByRole("button", { name: "Merge pdf into main, Tom, 1 commit" });
  merge.focus(); fireEvent.keyDown(merge, { key: "ArrowDown" });
  expect(document.activeElement?.getAttribute("aria-label")).toContain("Fix");
  merge.focus(); fireEvent.click(merge);
  fireEvent.keyDown(merge, { key: "ArrowDown" });
  const inner = screen.getByRole("button", { name: "Embed fonts, Tom with Claude" });
  expect(document.activeElement).toBe(inner);
  fireEvent.keyDown(inner, { key: "ArrowDown" });
  const fix = screen.getByRole("button", { name: "Fix a.ts, Kai, last week" });
  expect(document.activeElement).toBe(fix);
  fireEvent.click(fix); expect(onOpenChange).toHaveBeenLastCalledWith("f");
  fireEvent.keyDown(fix, { key: "Escape" }); expect(onOpenChange).toHaveBeenLastCalledWith(null);
  inner.focus(); fireEvent.keyDown(inner, { key: "Escape" });
  expect(merge.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(merge);
});
it("says when a commit lands", () => {
  const { rerender } = render(<CommitTrail commits={commits} />);
  expect(screen.queryByRole("button", { name: /Retry/ })).toBeNull();
  rerender(<CommitTrail commits={commits.map((c) => ({ ...c, pending: false }))} />);
  expect(screen.getAllByRole("status").some((s) => s.textContent === "Claude committed: Retry webhooks")).toBe(true);
});
