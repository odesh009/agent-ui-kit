import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentFleet, type FleetAgent } from "../../src/components/agent-fleet";

const agents: FleetAgent[] = [
  { id: "a", name: "Launch", task: "Launch it", status: "running", cost: 0.4, children: [{ id: "w", name: "Writer", task: "Write", status: "waiting", cost: 0.1, ask: "Shorter?" }, { id: "d", name: "Done one", task: "x", status: "done", cost: Number.NaN }] },
  { id: "b", name: "Support", task: "Answer", status: "done", cost: 0.5 },
];
it("sums costs, says what is urgent, opens one tree and answers", () => {
  vi.useFakeTimers();
  const onResolve = vi.fn();
  render(<AgentFleet agents={agents} onResolve={onResolve} />);
  expect(screen.getByRole("status").textContent).toBe("4 agents · 1 running · 1 needs you, $1.00");
  const [launch, support] = screen.getAllByRole("button", { expanded: undefined }).filter((b) => b.hasAttribute("data-rove"));
  expect(launch.textContent).toContain("1 needs you$0.50".replace("$", "$"));
  fireEvent.click(screen.getByRole("treeitem", { name: "Writer, Needs you" }));
  fireEvent.click(screen.getByText("Approve"));
  expect(onResolve).toHaveBeenCalledWith(agents[0].children![0], "approve");
  launch.focus();
  fireEvent.keyDown(launch, { key: "ArrowDown" });
  expect(document.activeElement).toBe(support);
  fireEvent.click(support);
  act(() => { vi.advanceTimersByTime(400); });
  expect(support.getAttribute("aria-expanded")).toBe("true");
  expect(screen.queryByRole("tree")).toBeNull();
  vi.useRealTimers();
});
