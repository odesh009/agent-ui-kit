import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AppDirectory } from "../../src/blocks/app-directory";

it("searches, connects after the spinner and disconnects at once", () => {
  vi.useFakeTimers();
  const onToggle = vi.fn();
  render(<AppDirectory apps={[{ id: "a", name: "Alpha" }, { id: "b", name: "Beta", connected: true }]} onToggle={onToggle} />);
  fireEvent.click(screen.getByRole("button", { name: "Connect Alpha" }));
  expect(onToggle).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(1000); });
  expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }), true);
  fireEvent.click(screen.getByRole("button", { name: "Disconnect Beta" }));
  expect(onToggle).toHaveBeenLastCalledWith(expect.objectContaining({ id: "b" }), false);
  expect(screen.getByText("1 connected")).toBeTruthy();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
  expect(screen.getByText("No apps match")).toBeTruthy();
  vi.useRealTimers();
});
