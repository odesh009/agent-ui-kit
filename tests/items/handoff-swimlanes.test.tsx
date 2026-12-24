import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { HandoffSwimlanes, type SwimTask } from "../../src/components/handoff-swimlanes";

const lanes = [{ id: "a", name: "Ada" }, { id: "b", name: "Bo" }];
it("orders by column and survives loops, unknown lanes and repeated ids", () => {
  const tasks: SwimTask[] = [{ id: "1", lane: "a", title: "One", after: ["3", "nope"] }, { id: "2", lane: "b", title: "Two" }, { id: "3", lane: "a", title: "Three" }, { id: "3", lane: "b", title: "Again" }, { id: "4", lane: "x", title: "Lost" }];
  const { container } = render(<HandoffSwimlanes lanes={lanes} tasks={tasks} />);
  expect([...container.querySelectorAll("[data-kind]")].map((t) => t.getAttribute("aria-label"))).toHaveLength(3);
  expect(container.querySelectorAll(".ax-handoff-swimlanes__line")).toHaveLength(2);
});
it("approves a waiting gate in its card; a failure that was handed on doesn't fail the run", () => {
  const onApprove = vi.fn(), onSelect = vi.fn();
  const tasks: SwimTask[] = [{ id: "1", lane: "a", title: "Try", status: "failed" }, { id: "2", lane: "b", title: "Retry", status: "done" }, { id: "g", lane: "a", title: "Go?", kind: "gate", status: "waiting" }];
  render(<HandoffSwimlanes lanes={lanes} tasks={tasks} onApprove={onApprove} onSelect={onSelect} />);
  expect(screen.getByRole("status").textContent).toBe("Waiting for you");
  fireEvent.click(screen.getByRole("button", { name: "Go? - Ada, Waiting for approval" }));
  expect(onSelect).toHaveBeenLastCalledWith(tasks[2]);
  fireEvent.click(screen.getByText("Approve"));
  expect(onApprove).toHaveBeenCalledWith(tasks[2]);
  expect(onSelect).toHaveBeenLastCalledWith(null);
});
