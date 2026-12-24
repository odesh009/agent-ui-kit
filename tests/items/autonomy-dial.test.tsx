import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AutonomyDial, asksFirst } from "../../src/components/autonomy-dial";

const actions = [{ id: "r", label: "Read", risk: "safe" as const }, { id: "s", label: "Send", risk: "risky" as const }];
it("sorts actions by level and lock", () => {
  expect([0, 1, 2].map((l) => actions.map((a) => asksFirst(a, l as 0, ["r"])))).toEqual([[true, true], [true, true], [true, false]]);
  const onPinnedChange = vi.fn();
  render(<AutonomyDial actions={actions} onPinnedChange={onPinnedChange} />);
  const runs = () => within(screen.getByRole("region", { name: /Runs on its own/ })).queryAllByRole("listitem").length;
  expect(runs()).toBe(1);
  fireEvent.click(screen.getByRole("radio", { name: "Full auto" }));
  expect(runs()).toBe(2);
  const lock = screen.getByRole("button", { name: "Always ask before: Read" });
  lock.focus(); fireEvent.click(lock);
  expect(onPinnedChange).toHaveBeenCalledWith(["r"]);
  expect(runs()).toBe(1);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Always ask before: Read", pressed: true }));
  expect(screen.getByRole("status").textContent).toBe("Full auto: 1 runs on its own, 1 asks you first");
});
