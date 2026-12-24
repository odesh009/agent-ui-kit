import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AgentBranches } from "../../src/components/agent-branches";

const agents = [{ id: "lead", name: "Lead" }, { id: "a", name: "A", parent: "lead", summary: 1000 }, { id: "b", name: "B", parent: "b" }];
const tasks = [{ id: "1", agent: "lead", label: "Plan", start: 0, end: 5, tokens: 4000 }, { id: "2", agent: "a", label: "Read", start: 5, end: 15, tokens: 300_000 }, { id: "3", agent: "lead", label: "Write", start: 16, end: 20 }];
it("adds tokens up to the clock, with the summary after the join", () => {
  render(<AgentBranches agents={agents} tasks={tasks} startAt={18} autoPlay={false} />);
  expect(screen.getByRole("meter", { name: "Lead context" }).getAttribute("aria-valuetext")).toBe("5K of 200K tokens");
  expect(screen.getByRole("meter", { name: "A context" }).getAttribute("aria-valuetext")).toBe("300K of 200K tokens, over the limit");
  expect(screen.getAllByRole("button", { name: "A, done" }).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
});
