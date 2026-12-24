import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RunControls } from "../../src/components/run-controls";

it("sends when idle, steers and queues while running, stops on Escape", () => {
  const calls = { onSend: vi.fn(), onSteer: vi.fn(), onQueue: vi.fn(), onStop: vi.fn() };
  const { rerender } = render(<RunControls {...calls} />);
  const type = (value: string, more = {}) => { const field = screen.getByRole("textbox"); fireEvent.change(field, { target: { value } }); fireEvent.keyDown(field, { key: "Enter", ...more }); };
  type("Go");
  expect(calls.onSend).toHaveBeenCalledWith("Go");
  rerender(<RunControls {...calls} status="running" prompt="Go" />);
  type("Shorter"); type("Then this", { altKey: true }); type("line", { shiftKey: true });
  expect(calls.onSteer.mock.calls).toEqual([["Shorter"]]);
  expect(calls.onQueue.mock.calls).toEqual([["Then this"]]);
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
  expect(calls.onStop).toHaveBeenCalledTimes(1);
});

it("counts the words it stopped at", () => {
  render(<RunControls status="stopped" prompt="Go" answer="one two three" steers={[{ at: 5, text: "Note" }]} />);
  expect(screen.getByRole("status").textContent).toBe("Stopped at 3 words");
  expect(screen.getByRole("note").previousSibling?.textContent).toBe("one two");
});
