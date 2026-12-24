import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PermissionRequest } from "../../src/components/permission-request";

const base = { agent: { name: "Coder" }, action: "push to main" };
it("allows with Enter for the chosen time, runs out and asks again", () => {
  const onDecisionChange = vi.fn();
  const { rerender } = render(<PermissionRequest {...base} now={1000} defaultScope="timed" duration={2} onDecisionChange={onDecisionChange} />);
  const card = screen.getByRole("dialog", { name: "Coder wants to push to main" });
  fireEvent.keyDown(screen.getByRole("radio", { name: "For 2 minutes" }), { key: "Enter" });
  expect(onDecisionChange).toHaveBeenLastCalledWith({ allow: true, scope: "timed", at: 1000, until: 121000 });
  expect(card.getAttribute("role")).toBe("group");
  expect(screen.getByText("2m left")).toBeTruthy();
  rerender(<PermissionRequest {...base} now={121000} defaultScope="timed" duration={2} onDecisionChange={onDecisionChange} />);
  fireEvent.click(screen.getByText("Ask again"));
  expect(onDecisionChange).toHaveBeenLastCalledWith(null);
});
it("has no Always when destructive, and Escape or Deny say no", () => {
  const onDecisionChange = vi.fn();
  render(<PermissionRequest {...base} risk="destructive" decision={null} defaultScope="always" now={5} onDecisionChange={onDecisionChange} />);
  expect(screen.queryByRole("radio", { name: "Always" })).toBeNull();
  fireEvent.keyDown(screen.getByRole("button", { name: /^Deny/ }), { key: "Enter" });
  expect(onDecisionChange).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(onDecisionChange).toHaveBeenCalledWith({ allow: false, scope: "once", at: 5 });
});
