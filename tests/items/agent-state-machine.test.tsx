import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentStateMachine } from "../../src/components/agent-state-machine";

const states = [{ id: "a", label: "Planning", visits: 2, time: 6000 }, { id: "b", label: "Ask", kind: "waiting" as const }, { id: "a", label: "Twice" }];
const transitions = [{ from: "a", to: "b", label: "needs approval", count: 2 }, { from: "a", to: "ghost", label: "lost" }];

it("names states and counts, leaves broken ones out, and approves where it waits", () => {
  const onApprove = vi.fn(), onSelect = vi.fn();
  render(<AgentStateMachine states={states} transitions={transitions} current="b" onApprove={onApprove} onSelect={onSelect} />);
  expect(screen.getByRole("button", { name: "Planning, entered 2 times, 6.0s spent here" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "needs approval: Planning to Ask, 2 times" })).toBeTruthy();
  expect(screen.getAllByRole("button")).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: "Ask, current state" }));
  expect(onSelect).toHaveBeenCalledWith({ state: states[1] });
  fireEvent.click(screen.getByRole("button", { name: "Approve", hidden: true }));
  expect(onApprove).toHaveBeenCalledWith(states[1]);
  expect(screen.queryByRole("dialog")).toBeNull();
});
