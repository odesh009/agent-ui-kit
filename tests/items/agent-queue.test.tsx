import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentQueue, type QueueJob } from "../../src/components/agent-queue";

const workers = [{ id: "w1", name: "Sonnet" }, { id: "w2", name: "Haiku" }];
const jobs: QueueJob[] = [
  { id: "a", name: "Old", kind: "llm", status: "queued", enqueuedAt: 1000 }, { id: "b", name: "Urgent", kind: "tool", status: "queued", enqueuedAt: 5000, priority: "high" },
  { id: "c", name: "Now", kind: "agent", status: "running", worker: "gone", enqueuedAt: 0, startedAt: 2000, estimate: 10_000 }, { id: "d", name: "Broken", kind: "llm", status: "failed", enqueuedAt: 0, startedAt: 100, endedAt: 900, error: "Timed out" },
];
it("puts high priority first, holds time back for a rate limit and promotes", () => {
  const onPromote = vi.fn();
  const { rerender } = render(<AgentQueue jobs={jobs} workers={workers} now={8000} rateLimits={[{ from: 6000, until: 9000 }]} onPromote={onPromote} />);
  const line = within(screen.getByRole("region", { name: "Queue" })).getAllByRole("button");
  expect(line.map((b) => b.getAttribute("aria-label"))).toEqual(["Urgent, Tool call, waiting 3.0s, 1 in line, high priority", "Old, LLM call, waiting 7.0s, 2 in line"]);
  expect(screen.getByRole("button", { name: "Now, Sub-agent, running 6.0s, 40%, held back" })).toBeTruthy();
  fireEvent.click(line[1]);
  fireEvent.click(screen.getByText("Move to front"));
  expect(onPromote).toHaveBeenCalledWith(jobs[0]);
  rerender(<AgentQueue jobs={jobs.map((j) => (j.id === "c" ? { ...j, status: "queued", attempt: 2, startedAt: undefined } : j))} workers={workers} now={9500} rateLimits={[{ from: 6000, until: 9000 }]} />);
  expect(screen.getByRole("status").textContent).toBe("The rate limit is over. Now is tried again");
});
it("walks the running jobs, then the queue", () => {
  render(<AgentQueue jobs={jobs} workers={workers} now={8000} />);
  const first = screen.getByRole("button", { name: /^Now/ });
  expect(first.tabIndex).toBe(0);
  expect(screen.getAllByRole("button").filter((b) => b.tabIndex === 0)).toHaveLength(1);
});
