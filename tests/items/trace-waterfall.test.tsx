import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TraceWaterfall, type TraceSpan } from "../../src/components/trace-waterfall";

const root: TraceSpan = { id: "r", name: "Run", kind: "agent", status: "running", start: 0, children: [
  { id: "a", name: "Plan", kind: "llm", status: "done", start: 0, end: 2000, cost: 0.1 },
  { id: "s", name: "Sub", kind: "subagent", status: "done", start: 2000, end: 9000, children: [{ id: "b", name: "search", kind: "tool", status: "failed", start: 2000, end: 7000, cost: 0.2, error: "Timed out" }] },
] };

it("adds costs up the tree, marks the slowest call and grows running spans to now", () => {
  render(<TraceWaterfall root={root} now={12000} />);
  expect(screen.getAllByRole("treeitem").map((r) => r.getAttribute("aria-label"))).toEqual([
    "Run, Agent, Running, 12s, $0.30", "Plan, LLM call, Done, 2.0s, $0.10", "Sub, Sub-agent, Done, 7.0s, $0.20", "search, Tool call, Failed, 5.0s, $0.20, slowest call",
  ]);
  expect(screen.getByRole("status").textContent).toBe("Trace: Live");
});
it("folds, unfolds and opens details by keyboard", () => {
  const onCollapsedChange = vi.fn();
  render(<TraceWaterfall root={root} now={12000} onCollapsedChange={onCollapsedChange} />);
  const item = (name: RegExp) => screen.getByRole("treeitem", { name, hidden: true });
  item(/^Sub/).focus();
  fireEvent.keyDown(item(/^Sub/), { key: "ArrowLeft" });
  expect(onCollapsedChange).toHaveBeenLastCalledWith(["s"]);
  fireEvent.keyDown(item(/^Sub/), { key: "ArrowRight" });
  fireEvent.keyDown(item(/^Sub/), { key: "ArrowRight" });
  expect(document.activeElement).toBe(item(/^search/));
  fireEvent.keyDown(document.activeElement!, { key: "Enter" });
  expect(screen.getByRole("dialog", { hidden: true }).textContent).toContain("Timed out");
});
