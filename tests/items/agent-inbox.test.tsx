import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentInbox, type AgentTask } from "../../src/components/agent-inbox";

const tasks: AgentTask[] = [{ id: "a", title: "Migrate", agent: "Opus", status: "waiting" }, { id: "b", title: "Digest", agent: "Haiku", status: "done", elapsed: 252_000 }];
it("moves a task by itself without a handler, after showing the new state", () => {
  vi.useFakeTimers();
  render(<AgentInbox tasks={tasks} />);
  expect(screen.getByRole("status").textContent).toBe("1 task needs you, 0 running");
  fireEvent.click(screen.getByRole("button", { name: /^Migrate/ }));
  fireEvent.click(screen.getByText("Approve"));
  expect(within(screen.getByRole("region", { name: "Needs you" })).getByText("Migrate")).toBeTruthy();
  act(() => { vi.advanceTimersByTime(600); });
  expect(within(screen.getByRole("region", { name: "Running" })).getByText("Migrate")).toBeTruthy();
  vi.useRealTimers();
});
it("leaves the status to the handler", () => {
  const onReject = vi.fn();
  render(<AgentInbox tasks={tasks} onReject={onReject} />);
  fireEvent.click(screen.getByText("Reject"));
  expect(onReject).toHaveBeenCalledWith(tasks[0]);
  expect(screen.getByRole("status").textContent).toBe("1 task needs you, 0 running");
});
