import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentLanes, type LaneTask } from "../../src/components/agent-lanes";

const agents = [{ id: "a", name: "Writer" }, { id: "b", name: "Ops" }];
const tasks: LaneTask[] = [{ id: "1", agentId: "a", title: "Draft", status: "waiting", start: 1_000_000, ask: "Publish it?" }, { id: "2", agentId: "a", title: "Older", status: "done", start: 900_000, end: 950_000 }, { id: "3", agentId: "nobody", title: "Lost", status: "running", start: 1_000_000 }];
it("decides a waiting task by itself when there are no handlers", () => {
  render(<AgentLanes agents={agents} tasks={tasks} now={1_060_000} />);
  fireEvent.click(screen.getByRole("button", { name: "Writer: Draft, Needs you, 1m 00s" }));
  fireEvent.click(screen.getByText("Approve"));
  expect(screen.getByRole("button", { name: /Writer: Draft, Running/ })).toBeTruthy();
  expect(screen.getByText("Idle")).toBeTruthy();
});
it("hands the decision and the open task over", () => {
  const onReject = vi.fn(), onOpen = vi.fn();
  render(<AgentLanes agents={agents} tasks={tasks} now={1_060_000} onReject={onReject} onOpen={onOpen} />);
  fireEvent.click(screen.getByRole("button", { name: /Draft/ }));
  fireEvent.click(screen.getByText("Reject"));
  expect(onReject).toHaveBeenCalledWith(tasks[0]);
  fireEvent.click(screen.getByRole("button", { name: /Older/ }));
  fireEvent.click(screen.getByText("Open"));
  expect(onOpen).toHaveBeenCalledWith(tasks[1]);
});
