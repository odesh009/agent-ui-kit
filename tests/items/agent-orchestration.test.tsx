import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AgentOrchestrationScreen } from "../../src/screens/agent-orchestration";

vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const card = (name: RegExp) => within(screen.getByRole("tree", { name: "Agents" })).getByRole("treeitem", { name });

it("walks the tree with the arrows and answers a waiting agent", () => {
  const resolve = vi.fn(), select = vi.fn();
  render(<AgentOrchestrationScreen onResolve={resolve} onSelect={select} />);
  const lead = card(/^Lead,/);
  act(() => lead.focus());
  fireEvent.keyDown(lead, { key: "ArrowDown" });
  expect(document.activeElement).toBe(card(/^Research,/));
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
  expect(document.activeElement).toBe(card(/^Forecast,.*Needs you, started by Lead/));
  fireEvent.keyDown(document.activeElement!, { key: "Enter" });
  expect(select).toHaveBeenLastCalledWith(expect.objectContaining({ id: "model" }));
  fireEvent.click(screen.getByText("Approve"));
  expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ id: "model" }), "approve");
  expect(card(/^Forecast, Builds the numbers, Running/)).toBeTruthy();
});

it("runs on, pauses, stops and starts over", () => {
  const control = vi.fn();
  const { container } = render(<AgentOrchestrationScreen onRunControl={control} defaultTab="Events" />);
  const clock = () => container.querySelector(".ax-agent-orchestration-clock")?.textContent;
  expect(clock()).toBe("Running1m 34s");
  act(() => { vi.advanceTimersByTime(6000); });
  expect(clock()).toBe("Running1m 40s");
  expect(screen.getByText("Opened the ridership table")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Pause run" }));
  act(() => { vi.advanceTimersByTime(5000); });
  expect(clock()).toBe("Paused1m 40s");
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(card(/^Research, .*Stopped/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Run again" }));
  expect(control.mock.calls.map((c) => c[0])).toEqual(["pause", "stop", "restart"]);
  expect(card(/^Research, .*Queued/)).toBeTruthy();
});

it("starts an empty run, and survives a circle and unknown parents", () => {
  const { unmount } = render(<AgentOrchestrationScreen empty />);
  fireEvent.click(screen.getAllByRole("button", { name: "Start run" })[0]);
  expect(card(/^Lead,.*Running/)).toBeTruthy();
  unmount();
  render(<AgentOrchestrationScreen agents={[{ id: "a", name: "A", parent: "b", status: "running", start: 0, cost: NaN }, { id: "b", name: "B", parent: "a", status: "done" }, { id: "c", name: "C", parent: "x", status: "failed", start: NaN }, { id: "c", name: "C", status: "queued" }]} defaultTab="Tokens & cost" />);
  expect(within(screen.getByRole("tree", { name: "Agents" })).getAllByRole("treeitem")).toHaveLength(3);
});

it("shows an agent's calls in the trace", () => {
  render(<AgentOrchestrationScreen />);
  const trace = screen.getByRole("tree", { name: "Trace" }), row = within(trace).getByRole("treeitem", { name: /^Survey,/ });
  act(() => row.focus());
  fireEvent.keyDown(row, { key: "ArrowRight" });
  expect(within(trace).getByRole("treeitem", { name: /^Sheets, Open the answers/ })).toBeTruthy();
  fireEvent.keyDown(row, { key: "ArrowRight" });
  fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(row);
});
