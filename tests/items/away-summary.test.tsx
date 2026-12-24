import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AwaySummary, type AwayItem } from "../../src/components/away-summary";

const now = new Date("2026-01-01T12:14:00").getTime(), since = now - 134 * 60_000;
const items: AwayItem[] = [{ id: "a", title: "Auth", kind: "done" }, { id: "b", title: "Queue", kind: "needs-you" }, { id: "c", title: "Sync", kind: "failed" }];

it("puts what needs you first, keeps the row in place once done and says so", () => {
  const { rerender } = render(<AwaySummary since={since} now={now} items={items} onAction={() => {}} />);
  expect(screen.getByRole("heading").textContent).toContain("2h 14m");
  const names = () => screen.getAllByRole("button", { name: /: / }).map((b) => b.getAttribute("aria-label"));
  expect(names()).toEqual(["Decide: Queue", "Retry: Sync", "Open: Auth"]);
  rerender(<AwaySummary since={since} now={now} items={items.map((x) => (x.id === "b" ? { ...x, kind: "done" as const } : x))} onAction={() => {}} />);
  expect(names()).toEqual(["Open: Queue", "Retry: Sync", "Open: Auth"]);
  expect(screen.getByRole("status").textContent).toBe("Queue: done. 0 need you");
});
it("folds with Escape, comes back to the action you left, and locks a working button", async () => {
  let done = () => {};
  const onAction = vi.fn(() => new Promise<void>((r) => { done = r; }));
  render(<AwaySummary since={since} now={now} items={items} onAction={onAction} />);
  const retry = screen.getByRole("button", { name: "Retry: Sync" });
  retry.focus();
  fireEvent.keyDown(retry, { key: "Escape" });
  expect(document.activeElement?.hasAttribute("data-divider")).toBe(true);
  fireEvent.click(document.activeElement!);
  expect(document.activeElement).toBe(retry);
  fireEvent.click(retry); fireEvent.click(retry);
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(retry.getAttribute("aria-disabled")).toBe("true");
  await act(async () => done());
  expect(retry.getAttribute("aria-disabled")).toBeNull();
});
