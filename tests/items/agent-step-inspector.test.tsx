import { act, fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentStepInspectorScreen } from "../../src/screens/agent-step-inspector";

vi.setConfig({ testTimeout: 30_000 });

it("runs an item again and shows what changed", async () => {
  vi.useFakeTimers();
  const onRerun = vi.fn();
  const { container } = render(<AgentStepInspectorScreen onRerun={onRerun} />);
  const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text)!;
  expect(container.querySelector("h2")!.textContent).toBe("Studio Lumen");
  expect(container.textContent).toContain("Needs a fix.");
  fireEvent.click(button("Re-run"));
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(onRerun).toHaveBeenCalledWith("write", "lumen", undefined);
  expect(container.textContent).not.toContain("Needs a fix.");
  fireEvent.click(button("Compare"));
  expect(container.querySelector("[data-before]")!.textContent).toContain("Congratulations on the award");
  vi.useRealTimers();
});

it("renders only the rows in view of a long list and moves by key", () => {
  const { container } = render(<AgentStepInspectorScreen defaultStep="find" />);
  const list = container.querySelector<HTMLElement>('[role="listbox"]')!;
  expect(container.querySelectorAll('[role="option"]').length).toBeLessThan(40);
  fireEvent.keyDown(list, { key: "ArrowDown" });
  expect(container.querySelector("h2")!.textContent).toBe("Studio Lumen");
});
