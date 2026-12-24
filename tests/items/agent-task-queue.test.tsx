import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentTaskQueue } from "../../src/components/agent-task-queue";

const jobs = ["A", "B", "C"].map((title) => ({ id: title, title, eta: 20 }));

it("only reads the front card while stacked, then reorders and removes", () => {
  const onJobsChange = vi.fn();
  render(<AgentTaskQueue agent={{ name: "Lumen" }} jobs={jobs} onJobsChange={onJobsChange} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Show all" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(screen.queryByRole("button", { name: "Run B next" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Run C next" }));
  expect(onJobsChange.mock.lastCall![0].map((j: any) => j.id)).toEqual(["A", "C", "B"]);
  fireEvent.click(screen.getByRole("button", { name: "Remove B" }));
  expect(onJobsChange.mock.lastCall![0].map((j: any) => j.id)).toEqual(["A", "C"]);
});
it("holds while the open list is pointed at", () => {
  const onHoldChange = vi.fn();
  const { container } = render(<AgentTaskQueue agent={{ name: "Lumen" }} jobs={jobs} defaultOpen onHoldChange={onHoldChange} />);
  fireEvent.pointerEnter(container.querySelector(".ax-agent-task-queue__cards")!);
  expect(screen.getByText("Paused while you look")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Stack" }));
  expect(onHoldChange.mock.calls).toEqual([[true], [false]]);
});
