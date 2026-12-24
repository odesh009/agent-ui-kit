import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ToolCallLens } from "../../src/components/tool-call-lens";

afterEach(() => vi.useRealTimers());
const calls = Array.from({ length: 100 }, (_, i) => ({ t: i, ms: i >= 40 && i <= 60 ? 900 : 100, outcome: i === 50 ? ("error" as const) : undefined, tool: "db" }));

it("sorts calls into results, slow from slowAfter on, and toggles them", () => {
  render(<ToolCallLens calls={[...calls, { t: NaN, ms: 1 }]} />);
  expect(screen.getByRole("group", { name: "100 calls, p95 900ms, 1 failed. Press Enter to mark a window" })).toBeTruthy();
  const slow = screen.getByRole("button", { name: /Slow/ });
  expect(slow.querySelector(".ax-sr")!.textContent).toBe("20");
  fireEvent.click(slow);
  expect(slow.getAttribute("aria-pressed")).toBe("true");
});
it("marks a window by keyboard, compares it with the usual and says the note", () => {
  vi.useFakeTimers();
  const { container } = render(<ToolCallLens calls={calls} notes={[{ from: 41, to: 59, text: "Database failover" }]} />);
  fireEvent.keyDown(screen.getByRole("group", { name: /Press Enter/ }), { key: "Enter" });
  act(() => void vi.advanceTimersByTime(2000));
  const [a, b] = screen.getAllByRole("slider");
  expect([a.getAttribute("aria-valuenow"), b.getAttribute("aria-valuenow")]).toEqual(["40", "59"]);
  expect(container.textContent).toContain("+800%");
  expect(screen.getByRole("status").textContent).toBe("Database failover");
  fireEvent.keyDown(b, { key: "End" });
  expect(b.getAttribute("aria-valuenow")).toBe("99");
  fireEvent.keyDown(b, { key: "Escape" });
  expect(screen.queryByRole("slider")).toBeNull();
});
