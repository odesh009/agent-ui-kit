import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { HandoffRelay } from "../../src/components/handoff-relay";

afterEach(() => { vi.useRealTimers(); });
const agents = [{ id: "a", name: "Ada" }, { id: "b", name: "Bo" }];
const events = [{ at: 0, agent: "a", text: "Start", cost: 1 }, { at: 200, agent: "a", to: "b", text: "over" }, { at: 400, agent: "b", text: "Approved", end: "approved" as const, cost: 2 }];
it("plays, reports each handoff once, and jumps without reporting again", () => {
  vi.useFakeTimers();
  const onHandoff = vi.fn(), onFinish = vi.fn();
  render(<HandoffRelay agents={agents} events={events} onHandoff={onHandoff} onFinish={onFinish} />);
  for (let i = 0; i < 12; i++) act(() => { vi.advanceTimersByTime(50); });
  expect(onHandoff.mock.calls).toEqual([["a", "b"]]);
  expect(onFinish).toHaveBeenCalledOnce();
  expect(screen.getByText("$3.00")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Bo, approved" }));
  fireEvent.click(screen.getByText("Jump to 200ms"));
  expect(screen.getByRole("status").textContent).toBe("Bo has the task");
  expect(onHandoff).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: "Resume" })).toBeTruthy();
});
it("follows your time without controls", () => {
  render(<HandoffRelay agents={agents} events={events} time={100} />);
  expect(screen.getByRole("status").textContent).toBe("Ada has the task");
  expect(screen.queryByRole("button", { name: "Restart" })).toBeNull();
});
