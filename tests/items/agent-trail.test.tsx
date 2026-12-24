import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentTrail, type TrailStep } from "../../src/components/agent-trail";

const subs = Array.from({ length: 9 }, (_, i) => ({ title: `Sub ${i + 1}`, state: i === 5 ? ("running" as const) : undefined }));
const steps: TrailStep[] = [{ id: "a", title: "Read", state: "done", duration: 8000 }, { id: "b", title: "Patch", state: "running", substeps: subs }, { id: "c", title: "Release", state: "waiting", ask: "Ship it?" }];

it("folds long sub-step lists around the running one", () => {
  render(<AgentTrail steps={steps} />);
  expect(screen.queryByText("Sub 3")).toBeNull();
  expect(screen.getByRole("button", { name: "+1 more" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "+3 earlier" }));
  expect(screen.getByText("Sub 3")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Show fewer" })).toBeTruthy();
});
it("asks for approval, starts on Approve and announces what finished", () => {
  const onApprove = vi.fn();
  const { rerender } = render(<AgentTrail steps={steps} onApprove={onApprove} />);
  const ask = screen.getByRole("button", { name: "Needs you" });
  fireEvent.click(ask);
  const approve = screen.getByRole("button", { name: "Approve" });
  expect(document.activeElement).toBe(approve);
  fireEvent.keyDown(approve, { key: "Escape" });
  expect(document.activeElement).toBe(ask);
  fireEvent.click(ask); fireEvent.click(approve);
  expect(onApprove).toHaveBeenCalledWith(steps[2]);
  rerender(<AgentTrail steps={[steps[0], { ...steps[1], state: "done" }, steps[2]]} />);
  expect(screen.getByRole("status").textContent).toBe("Patch – Done");
});
