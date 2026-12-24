import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WorkflowRunTimeline, type WorkflowRun } from "../../src/components/workflow-run-timeline";

const day = new Date(2026, 11, 14).getTime(), at = (h: number) => day + h * 36e5;
const runs: WorkflowRun[] = [
  { id: "1", label: "Run #1", subject: "Vela", phases: [{ id: "a", kind: "trigger", title: "Start", start: at(5.5), end: at(6) }, { id: "b", kind: "approval", title: "Approve", start: at(6), status: "waiting" }] },
  { id: "2", label: "Run #2", phases: [{ id: "a", kind: "action", title: "Send", start: at(1), end: at(2), status: "failed" }] },
  { id: "old", label: "Before", phases: [{ id: "a", kind: "action", title: "Send", start: at(-9), end: at(-8) }] },
];
it("says how each run stands, leaves out runs outside the range and opens one", () => {
  const onOpen = vi.fn(), onShift = vi.fn();
  render(<WorkflowRunTimeline runs={runs} from={day} to={at(12)} now={at(9)} onOpen={onOpen} onShift={onShift} />);
  fireEvent.click(screen.getByRole("button", { name: "Run #1, Vela - Needs you, 05:30 to now" }));
  expect(onOpen).toHaveBeenCalledWith("1");
  expect(screen.getByRole("button", { name: "Run #2 - Failed, 01:00 to 02:00" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Before/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Later" }));
  expect(onShift).toHaveBeenCalledWith(1);
});
it("shows every phase of the run pointed at", () => {
  render(<WorkflowRunTimeline runs={runs} from={day} to={at(12)} now={at(9)} />);
  fireEvent.pointerEnter(screen.getByRole("button", { name: /Run #1/ }));
  expect(screen.getByRole("tooltip", { hidden: true }).textContent).toContain("Waiting 3h 00m");
});
