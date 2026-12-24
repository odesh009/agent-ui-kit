import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentExecutionsScreen, type AexRun } from "../../src/screens/agent-executions";

vi.setConfig({ testTimeout: 30_000 });

it("approves a run and retries another, which starts what waits behind it", () => {
  const approve = vi.fn(), retry = vi.fn();
  const runs: AexRun[] = [
    { id: "a", title: "Ask", agent: "x", start: 1000, status: "waiting", ask: "Go on?" }, { id: "f", title: "Broke", agent: "gone", start: 1000, end: 2000, status: "failed", error: "No access" },
    { id: "d", title: "Ready", agent: "x", start: 0, end: 900, status: "done" }, { id: "b", title: "Behind", agent: "x", start: 9000, status: "blocked", dependsOn: ["d"], blockedBy: "Ready" },
  ];
  const { container } = render(<AgentExecutionsScreen agents={[{ id: "x", name: "Ex" }]} runs={runs} now={60_000} defaultOpen="a" onApprove={approve} onRetry={retry} />);
  const row = (start: string) => container.querySelector<HTMLElement>(`button[aria-label^="${start}"]`)!;
  expect(row("Broke").getAttribute("aria-label")).toContain("Removed agent");
  fireEvent.click(screen.getByText("Approve"));
  expect(approve).toHaveBeenCalledWith(runs[0]);
  expect(row("Ask").getAttribute("aria-label")).toContain("Running");
  expect(row("Behind").getAttribute("aria-label")).toContain("Running");
  fireEvent.click(row("Broke"));
  fireEvent.click(screen.getByText("Retry"));
  expect(retry).toHaveBeenCalledWith(runs[1]);
  fireEvent.click(row("Broke"));
  expect(row("Broke").getAttribute("aria-current")).toBeNull();
});

it("draws only the rows in view of a long list, and End still gets to the last", () => {
  const many = Array.from({ length: 1000 }, (_, i): AexRun => ({ id: `r${i}`, title: `Run ${i}`, agent: "x", start: i, end: i + 1, status: "done" }));
  const { container } = render(<AgentExecutionsScreen agents={[]} runs={many} now={2000} defaultOpen={null} />);
  const rows = () => [...container.querySelectorAll<HTMLElement>("button[data-index]")];
  expect(rows().length).toBeLessThan(80);
  rows()[0].focus();
  fireEvent.keyDown(rows()[0], { key: "End" });
  expect(document.activeElement?.getAttribute("data-index")).toBe("999");
});
