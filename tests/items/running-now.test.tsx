import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RunningNow, type RunningTask } from "../../src/components/running-now";

const tasks: RunningTask[] = [{ id: "a", title: "Ingest", step: "Embedding", done: 2, total: 4, state: "running" }, { id: "b", title: "Refund", step: "Approve", done: 1, total: 3, state: "needs-you" }];

it("sums up, opens with the arrows and hands the focus on when a task finishes", () => {
  const onPause = vi.fn();
  const { rerender } = render(<RunningNow tasks={tasks} onPause={onPause} onOpen={() => {}} />);
  const trigger = screen.getByRole("button", { name: "Background tasks: 1 running, 1 needs you" });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "ArrowUp" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Refund – needs you. Approve. 1 of 3 steps");
  fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Ingest – running. Embedding. 2 of 4 steps");
  const pause = screen.getByLabelText("Pause Ingest");
  act(() => pause.focus());
  fireEvent.click(pause);
  expect(onPause).toHaveBeenCalledWith("a");
  rerender(<RunningNow tasks={[{ ...tasks[0], state: "done" }, tasks[1]]} onPause={onPause} onOpen={() => {}} />);
  expect(document.activeElement?.getAttribute("data-task")).toBe("a");
  expect(screen.getByRole("status").textContent).toBe("Ingest: Done");
});
