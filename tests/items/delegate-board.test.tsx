import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DelegateBoard } from "../../src/components/delegate-board";

afterEach(() => { vi.useRealTimers(); });
const agents = [{ id: "a", name: "Ada", current: 10 }, { id: "b", name: "Bo" }];
const task = (id: string, estimate = 5) => ({ id, title: `Task ${id}`, estimate });
it("hands over by keyboard", () => {
  const onAssign = vi.fn();
  render(<DelegateBoard agents={agents} tasks={[task("1")]} onAssign={onAssign} />);
  const button = screen.getByRole("button", { name: /Task 1/ });
  for (const key of ["Enter", "ArrowDown", "Enter"]) fireEvent.keyDown(button, { key });
  expect(onAssign).toHaveBeenLastCalledWith("1", "b");
  fireEvent.keyDown(button, { key: "1" });
  expect(onAssign).toHaveBeenLastCalledWith("1", "a");
});
it("Auto goes to the least busy agent and stops when the pile is empty", () => {
  vi.useFakeTimers();
  render(<DelegateBoard agents={agents} tasks={[task("1", 20), task("2"), task("3", 1)]} />);
  fireEvent.click(screen.getByRole("switch", { name: "Auto" }));
  for (let i = 0; i < 5; i++) act(() => { vi.advanceTimersByTime(1000); });
  const names = (agent: string) => within(screen.getByRole("list", { name: `Queue of ${agent}` })).getAllByRole("button").map((b) => b.textContent);
  expect(names("Bo")).toEqual(["Task 1, running"]);
  expect(names("Ada")).toEqual(["Task 2, running", "Task 3"]);
});
