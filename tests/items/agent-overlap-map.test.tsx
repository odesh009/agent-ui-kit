import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentOverlapMap, type OverlapConflict } from "../../src/components/agent-overlap-map";

const people = [{ id: "p", name: "Priya Nair" }, { id: "k", name: "🦊 Kit Fox" }, { id: "j", name: "Jonas Weber" }];
const conflicts: OverlapConflict[] = [
  { id: "1", label: "Same files", title: "Both edit a.ts", severity: "low", sides: [{ personId: "p", agentName: "Codex" }, { personId: "p", agentName: "Codex" }, { personId: "k", agentName: "Claude" }] },
  { id: "2", label: "Contradicts", title: "50 or 25 seats", severity: "high", sides: [{ personId: "p", agentName: "Codex" }, { personId: "gone", agentName: "X" }] }, { id: "3", label: "Nobody", title: "", severity: "high", sides: [{ personId: "gone", agentName: "X" }] },
];
it("ranks the conflicts, leaves strangers out and goes from an agent to its conflict", () => {
  const onSelectConflict = vi.fn(), onSelectPerson = vi.fn();
  render(<AgentOverlapMap people={people} conflicts={conflicts} onSelectConflict={onSelectConflict} onSelectPerson={onSelectPerson} />);
  expect(screen.getByText("Kit")).toBeTruthy();
  expect(screen.getByText(/In sync: Jonas/)).toBeTruthy();
  expect(screen.getAllByRole("button", { name: /: / }).map((b) => b.getAttribute("aria-label"))).toEqual(["Contradicts: 50 or 25 seats. Needs a decision", "Same files: Both edit a.ts. Minor"]);
  fireEvent.click(screen.getByRole("button", { name: "Priya Nair's Codex, 2 overlaps" }));
  expect(onSelectPerson).toHaveBeenLastCalledWith("p");
  fireEvent.click(document.querySelector("[role=dialog][aria-label=\"Priya Nair's Codex\"] li button")!);
  expect(onSelectPerson).toHaveBeenLastCalledWith(null);
  expect(onSelectConflict).toHaveBeenLastCalledWith("1");
});
