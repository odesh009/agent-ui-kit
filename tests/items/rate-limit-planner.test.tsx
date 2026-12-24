import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RateLimitPlanner, type PlannedRun } from "../../src/components/rate-limit-planner";

const runs: PlannedRun[] = [{ id: "a", name: "A", at: 600, peak: 80 }, { id: "b", name: "B", at: 600, peak: 80 }];

it("spreads overlapping runs until the day fits", () => {
  const change = vi.fn();
  render(<RateLimitPlanner defaultRuns={runs} limit={100} onRunsChange={change} />);
  expect(screen.getByText("Over the limit")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Spread out" }));
  expect(change).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Over the limit")).toBeNull();
  expect(runs[1].at).toBe(600);
});

it("moves, locks and removes with the keyboard", () => {
  render(<RateLimitPlanner defaultRuns={[{ id: "old", name: "Old", at: 420, peak: 10 }, { ...runs[0], peak: NaN }]} limit={100} now={480} />);
  const a = screen.getByRole("slider", { name: "A" });
  fireEvent.keyDown(a, { key: "ArrowRight" });
  expect(a.getAttribute("aria-valuetext")).toMatch(/^starts 10:15/);
  fireEvent.keyDown(a, { key: "ArrowLeft", shiftKey: true });
  expect(a.getAttribute("aria-valuetext")).toMatch(/^starts 09:15/);
  fireEvent.keyDown(a, { key: "Home" });
  expect(a.getAttribute("aria-valuetext")).toMatch(/^starts 08:00/);
  const old = screen.getByRole("slider", { name: "Old" });
  fireEvent.keyDown(old, { key: "ArrowRight" });
  expect(old.getAttribute("aria-valuetext")).toMatch(/^starts 07:00/);
  fireEvent.keyDown(a, { key: "Delete" });
  expect(screen.queryByRole("slider", { name: "A" })).toBeNull();
});
