import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RunWindow } from "../../src/components/run-window";

it("moves with the arrows, stays on the ruler and keeps two steps", () => {
  const change = vi.fn();
  render(<RunWindow range={[1320, 1560]} start={1430} end={1440} now={1400} onChange={change} />);
  const win = screen.getByRole("slider", { name: "Run, window" });
  expect(win.getAttribute("aria-valuetext")).toBe("23:50 to 00:00");
  expect(screen.getByText("Starts in 30 min")).toBeTruthy();
  fireEvent.keyDown(win, { key: "ArrowRight" });
  expect(change).toHaveBeenLastCalledWith(1435, 1445);
  fireEvent.keyDown(win, { key: "ArrowRight", shiftKey: true });
  expect(change).toHaveBeenLastCalledWith(1460, 1470);
  fireEvent.keyDown(screen.getByRole("slider", { name: "Start" }), { key: "ArrowLeft" });
  expect(change).toHaveBeenLastCalledWith(1425, 1440);
  change.mockClear();
  fireEvent.keyDown(screen.getByRole("slider", { name: "End" }), { key: "ArrowLeft" });
  expect(change).not.toHaveBeenCalled();
});
