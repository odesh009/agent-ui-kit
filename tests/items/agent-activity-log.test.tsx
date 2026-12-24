import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentActivityLog, type ActivityEntry } from "../../src/components/agent-activity-log";

const ask: ActivityEntry = { id: "q", kind: "ask", action: "wants to deploy" };
it("answers a question, and hides the buttons once answered", () => {
  const onAnswer = vi.fn();
  const { rerender } = render(<AgentActivityLog entries={[ask]} onAnswer={onAnswer} />);
  fireEvent.click(screen.getByText("Not now"));
  expect(onAnswer).toHaveBeenCalledWith(ask, "denied");
  rerender(<AgentActivityLog entries={[{ ...ask, answer: "approved" }]} onAnswer={onAnswer} />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByText("Approved")).toBeTruthy();
});
it("survives unknown agents, threads and merges, and says when it works", () => {
  render(<AgentActivityLog entries={[{ id: "a", kind: "read", agent: "x", action: "read", thread: "t", status: "running" }, { id: "a", kind: "tool", action: "merged", merges: ["nope", "t"], at: "bad" }]} />);
  expect(screen.getByRole("status").textContent).toBe("Working");
});
