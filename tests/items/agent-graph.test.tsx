import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentGraph, type GraphNode } from "../../src/components/agent-graph";

const nodes: GraphNode[] = [{ id: "a", kind: "agent", name: "Lead", status: "working", cost: 0.3 }, { id: "b", kind: "agent", name: "Coder", status: "waiting", doing: "Push?" }, { id: "t", kind: "tool", name: "Web", cost: Number.NaN }];
it("names nodes, counts the last minute and opens a card", () => {
  const onSelect = vi.fn();
  render(<AgentGraph nodes={nodes} now={100_000} edges={[["a", "ghost"]]} calls={[{ id: "1", from: "a", to: "t", at: 90_000, status: "ok", ms: 820, label: "pricing" }, { id: "2", from: "a", to: "t", at: 10_000 }]} onSelect={onSelect} />);
  const lead = screen.getByRole("button", { name: "Lead, agent, Working, 1 call in the last minute" });
  expect(screen.getByRole("status").textContent).toBe("1 needs you");
  expect(screen.getByRole("list", { name: "Agents and calls" }).textContent).toContain("Lead: Working, called Web 1 time in the last minute, cost $0.30");
  fireEvent.click(lead);
  expect(onSelect).toHaveBeenLastCalledWith(nodes[0]);
  expect(screen.getByRole("dialog", { name: "Lead" }).textContent).toContain("820ms");
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(onSelect).toHaveBeenLastCalledWith(null);
  expect(document.activeElement).toBe(lead);
});
