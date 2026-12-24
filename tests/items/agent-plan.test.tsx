import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentPlan } from "../../src/components/agent-plan";

const steps = ["Pull", "Draft", "Send"].map((title) => ({ id: title, title }));
const titles = () => [...document.querySelectorAll("[data-id]")].map((el) => el.getAttribute("aria-label"));
it("moves, renames, adds and removes from the keyboard, then runs the result", () => {
  vi.useFakeTimers();
  const onRun = vi.fn();
  render(<AgentPlan title="Memo" defaultSteps={steps} onRun={onRun} />);
  const [pull] = screen.getAllByRole("listitem");
  fireEvent.keyDown(pull, { key: "ArrowDown", altKey: true });
  expect(titles()).toEqual(["1, Draft", "2, Pull", "3, Send"]);
  expect(screen.getByRole("status").textContent).toBe("Moved 'Pull' to position 2 of 3");
  fireEvent.keyDown(screen.getAllByRole("listitem")[0], { key: "Enter" });
  const field = screen.getByLabelText("Step name");
  fireEvent.change(field, { target: { value: "Write" } });
  fireEvent.keyDown(field, { key: "Enter" });
  fireEvent.change(screen.getByLabelText("Add step"), { target: { value: "Celebrate" } });
  fireEvent.keyDown(screen.getByLabelText("Add step"), { key: "Enter" });
  fireEvent.keyDown(screen.getAllByRole("listitem")[1], { key: "Delete" });
  act(() => void vi.runAllTimers());
  expect(titles()).toEqual(["1, Write", "2, Send", "3, Celebrate"]);
  fireEvent.click(screen.getByText("Run plan"));
  expect(onRun.mock.calls[0][0].map((s: { title: string }) => s.title)).toEqual(["Write", "Send", "Celebrate"]);
  vi.useRealTimers();
});
it("offers a retry on the failed step only while it runs", () => {
  const onRetry = vi.fn();
  render(<AgentPlan steps={[{ ...steps[0], status: "done", duration: 1200 }, { ...steps[1], status: "error", error: "No access" }]} status="running" onRetry={onRetry} />);
  expect(screen.getByText("1.2s")).toBeTruthy();
  fireEvent.click(screen.getByText("Retry from here"));
  expect(onRetry).toHaveBeenCalledWith("Draft");
});
