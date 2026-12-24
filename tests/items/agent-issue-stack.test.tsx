import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentIssueStack } from "../../src/components/agent-issue-stack";

const issues = ["One", "Two", "Three"].map((title) => ({ id: title, title }));
it("goes on by itself, with arrows and to both ends", () => {
  vi.useFakeTimers();
  vi.stubGlobal("IntersectionObserver", class { constructor(private cb: (e: unknown[]) => void) {} observe() { this.cb([{ isIntersecting: true }]); } disconnect() {} });
  const onChange = vi.fn();
  render(<AgentIssueStack issues={issues} interval={2000} onChange={onChange} />);
  act(() => void vi.advanceTimersByTime(2000));
  expect(onChange).toHaveBeenLastCalledWith(issues[1], 1);
  const view = screen.getByRole("region", { name: "Issues" });
  fireEvent.keyDown(view, { key: "End" });
  expect(screen.getByRole("group", { name: "3 of 3: Three" })).toBeTruthy();
  fireEvent.keyDown(view, { key: "ArrowRight" });
  expect(onChange).toHaveBeenLastCalledWith(issues[0], 0);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
