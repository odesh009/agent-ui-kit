import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FanoutGrid } from "../../src/components/fan-out-grid";

it("walks the cells, keeps one open, retries the failed and works out the time left", () => {
  const onSelect = vi.fn(), onRetry = vi.fn();
  render(<FanoutGrid workers={2} onSelect={onSelect} onRetry={onRetry} tasks={[{ id: "a", label: "A", status: "done", start: 0, end: 4000 }, { id: "b", label: "B", status: "failed", error: "No" }, { id: "c", label: "C", status: "queued" }, { id: "d", label: "D", status: "queued" }]} />);
  expect(screen.getByText("4.0s left")).toBeTruthy();
  const grid = screen.getByRole("listbox");
  fireEvent.keyDown(grid, { key: "ArrowRight" });
  expect(document.getElementById(grid.getAttribute("aria-describedby")!)!.textContent).toContain("BFailedNo");
  fireEvent.keyDown(grid, { key: "Enter" });
  expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "b" }));
  fireEvent.keyDown(grid, { key: "Escape" });
  expect(onSelect).toHaveBeenLastCalledWith(null);
  fireEvent.click(screen.getByText("Retry failed"));
  expect(onRetry).toHaveBeenCalledWith(["b"]);
});
