import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AgentRunScreen, type RunStep } from "../../src/screens/agent-run";

vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const steps: RunStep[] = [{ id: "a", title: "First", calls: [{ name: "x", summary: "X", duration: 400 }] }, { id: "b", title: "Second", approval: { title: "Allow it" }, calls: [{ name: "y", summary: "Y", duration: 400 }] }];
const pass = (ms: number) => { for (let i = 0; i < ms; i += 200) act(() => { vi.advanceTimersByTime(200); }); };
const now = (c: HTMLElement) => c.querySelector('[aria-current="step"]')?.textContent;

it("waits for the approval, then finishes", () => {
  const approve = vi.fn(), done = vi.fn();
  const { container, getByText } = render(<AgentRunScreen steps={steps} onApprove={approve} onDone={done} />);
  pass(3000);
  expect(now(container)).toContain("Waits for your approval");
  expect(done).not.toHaveBeenCalled();
  fireEvent.click(getByText("Approve", { exact: false, selector: "button, button *" }));
  pass(3000);
  expect(approve).toHaveBeenCalledWith("b");
  expect(done).toHaveBeenCalledTimes(1);
});

it("shows the steps' own status with autoRun off", () => {
  const { container } = render(<AgentRunScreen autoRun={false} steps={[{ ...steps[0], status: "running" }, { ...steps[1], status: "queued" }]} />);
  pass(3000);
  expect(now(container)).toContain("First");
});
