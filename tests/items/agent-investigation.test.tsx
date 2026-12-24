import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentInvestigationScreen } from "../../src/screens/agent-investigation";

vi.setConfig({ testTimeout: 30_000 });

it("opens a step on the right, and folds it with the same row", () => {
  const { container } = render(<AgentInvestigationScreen />);
  const row = screen.getByRole("button", { name: /^Explain the query on the replica, Database, .*failed$/ });
  fireEvent.click(row);
  expect(row.getAttribute("aria-expanded")).toBe("true");
  expect(container.textContent).toContain("The replica canceled the statement");
  fireEvent.click(row);
  expect(row.getAttribute("aria-expanded")).toBe("false");
});

it("moves with the arrows and answers the fix once", () => {
  const approve = vi.fn();
  const { container } = render(<AgentInvestigationScreen onApprove={approve} />);
  const rows = container.querySelectorAll<HTMLElement>(".ax-agent-investigation-steps button");
  rows[0].focus();
  fireEvent.keyDown(rows[0], { key: "ArrowDown" });
  expect(document.activeElement).toBe(rows[1]);
  fireEvent.keyDown(rows[1], { key: "End" });
  expect(document.activeElement).toBe(rows[rows.length - 1]);
  fireEvent.click(screen.getByText("Approve"));
  expect(approve).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Deny")).toBeNull();
  expect(container.querySelector(".ax-agent-investigation-answer")?.textContent).toBe("Approved");
});

it("survives unknown agents and broken numbers", () => {
  render(<AgentInvestigationScreen agents={[{ id: "a", name: "A" }]} steps={[{ id: "1", agent: "x", label: "Lost", start: 0, end: 2 }, { id: "1", agent: "a", label: "Odd", start: NaN, end: 1 }, { id: "1", agent: "a", label: "Fine", start: 1, end: 3 }]} />);
  expect(screen.getByRole("button", { name: /Lost, Removed agent/ })).toBeTruthy();
});
