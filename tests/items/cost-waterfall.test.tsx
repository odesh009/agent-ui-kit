import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CostWaterfall, type CostStep } from "../../src/components/cost-waterfall";

const steps: CostStep[] = [
  { id: "a", name: "Plan", kind: "llm", status: "done", tokensIn: 1000, tokensOut: 500, cost: 0.1 },
  { id: "r", name: "Researcher", kind: "agent", status: "done", children: [{ id: "s", name: "search", kind: "tool", status: "done", cost: 0.3, input: "query" }, { id: "x", name: "read", kind: "tool", status: "failed", cost: NaN, error: "Timed out" }] },
  { id: "c", name: "Credit", kind: "tool", status: "running", cost: -0.05 },
];
const row = (name: RegExp) => screen.getByRole("treeitem", { name });

it("adds up sub-agents, folds with the arrows and jumps to the most expensive step", () => {
  const onOpenChange = vi.fn();
  render(<CostWaterfall steps={steps} defaultCollapsed={["r"]} onOpenChange={onOpenChange} />);
  expect(screen.getByRole("status").textContent).toBe("Live");
  expect(screen.getByText("$0.350")).toBeTruthy();
  expect(row(/^Researcher, Sub-agent, done, \$0.300/).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("treeitem", { name: /^search/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Most expensive/ }));
  expect(document.activeElement).toBe(row(/^search/));
  expect(onOpenChange).toHaveBeenLastCalledWith("s", steps[1].children![0]);
  fireEvent.keyDown(row(/^search/), { key: "Escape" });
  expect(onOpenChange).toHaveBeenLastCalledWith(null, undefined);
  fireEvent.keyDown(row(/^search/), { key: "ArrowLeft" });
  expect(document.activeElement).toBe(row(/^Researcher/));
  fireEvent.keyDown(row(/^Researcher/), { key: "ArrowLeft" });
  expect(screen.queryByRole("treeitem", { name: /^search/ })).toBeNull();
});
it("switches to tokens", () => {
  render(<CostWaterfall steps={steps} />);
  fireEvent.click(screen.getByRole("button", { name: "Tokens" }));
  expect(screen.getByText("1K in, 500 out")).toBeTruthy();
});
