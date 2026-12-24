import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentGroup } from "../../src/components/agent-group";

const lead = { id: "l", name: "Claude" };
it("opens, moves the focus along and folds with Escape", () => {
  const onOpenChange = vi.fn();
  render(<AgentGroup title="Launch" lead={lead} agents={[{ id: "a", name: "Grok", state: "working", task: "Pull prices" }, { id: "b", name: "Cursor" }]} message={{ from: "a", to: "Maya", text: "Done" }} max={2} onOpenChange={onOpenChange} />);
  const pill = screen.getByLabelText("Launch. Claude leads 2 subagents, 1 at work, 0 done. Show the group");
  expect(pill.textContent).toBe("+1");
  fireEvent.click(pill);
  const close = screen.getByLabelText("Fold the group");
  expect(document.activeElement).toBe(close);
  expect(screen.getByText("Last message, from Grok to Maya: Done")).toBeTruthy();
  fireEvent.keyDown(close, { key: "Escape" });
  expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  expect(document.activeElement).toBe(pill);
});
it("says so without subagents", () => { render(<AgentGroup title="x" lead={lead} agents={[]} defaultOpen />); expect(screen.getByText("Claude has no subagents yet")).toBeTruthy(); });
