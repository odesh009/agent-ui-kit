import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AgentTiming } from "../../src/components/agent-timing";

const participants = [{ id: "a", name: "Lead" }, { id: "b", name: "Coder" }];
const segments = [
  { who: "a", state: "thinking" as const, start: 0, end: 4 }, { who: "a", state: "tool" as const, start: 4, end: 9.5, label: "search" },
  { who: "b", state: "tool" as const, start: 10, label: "edit_file" }, { who: "ghost", state: "tool" as const, start: 1 },
];
it("names steps with their times and walks rows and steps", () => {
  render(<AgentTiming participants={participants} segments={segments} handoffs={[{ from: "a", to: "b", at: 9.8, label: "Go" }]} now={12} />);
  const first = screen.getByRole("button", { name: "Lead, thinking, from 0:00 for 4.0s" });
  const tool = screen.getByRole("button", { name: "Lead, tool call, search, from 0:04 for 5.5s" });
  const open = screen.getByRole("button", { name: "Coder, tool call, edit_file, from 0:10 and still running" });
  expect(screen.getAllByRole("button")).toHaveLength(3);
  expect(screen.getByText("Lead hands off to Coder: Go, at 0:09")).toBeTruthy();
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  expect(document.activeElement).toBe(tool);
  fireEvent.keyDown(tool, { key: "ArrowDown" });
  expect(document.activeElement).toBe(open);
});
