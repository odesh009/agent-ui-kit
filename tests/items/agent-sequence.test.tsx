import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentSequence, type SeqMessage } from "../../src/components/agent-sequence";

const participants = [{ id: "a", name: "Lead" }, { id: "b", name: "Coder" }];
const messages: SeqMessage[] = [
  { id: "1", from: "a", to: "b", label: "Fix it", at: 5_000 },
  { id: "x", from: "a", to: "ghost", label: "Lost" },
  { id: "2", from: "b", to: "a", label: "Done", kind: "reply", replyTo: "1", at: 3_725_000 },
];

it("names messages, skips unknown participants and formats long times", () => {
  render(<AgentSequence participants={participants} messages={messages} />);
  expect(screen.getByRole("button", { name: "Lead to Coder: Fix it, 0:05" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Coder to Lead: Done, reply, 1:02:05" })).toBeTruthy();
  expect(screen.queryByText("Lost")).toBeNull();
});
it("walks with the arrows and opens and closes a card", () => {
  const onSelect = vi.fn();
  render(<AgentSequence participants={participants} messages={messages} onSelect={onSelect} />);
  const first = screen.getByRole("button", { name: /Fix it/ });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowDown" });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: /Done/ }));
  fireEvent.click(document.activeElement!);
  expect(onSelect).toHaveBeenLastCalledWith(messages[2]);
  expect(screen.getByRole("dialog", { hidden: true }).textContent).toContain("took");
  fireEvent.click(screen.getByRole("button", { name: "Close", hidden: true }));
  expect(onSelect).toHaveBeenLastCalledWith(null);
});
