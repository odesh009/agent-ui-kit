import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsSubscriptionScreen, subscriptionLines } from "../../src/screens/settings-subscription";

vi.setConfig({ testTimeout: 30_000 });

it("sums the next bill and follows a new plan", () => {
  expect(subscriptionLines({ plan: "team", cycle: "yearly", seats: 2, addon: true }).map((l) => l.amount)).toEqual([576, 144]);
  const save = vi.fn(), go = vi.fn();
  render(<SettingsSubscriptionScreen onSave={save} onNavigate={go} />);
  expect(screen.getAllByText("$246.20").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByText("Compare plans"));
  fireEvent.click(screen.getByRole("button", { name: /^Switch to Business/ }));
  expect(save.mock.lastCall![0]).toMatchObject({ plan: "business", cycle: "monthly" });
  expect(screen.getAllByText("$486.20").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByLabelText("Add seats"));
  expect(go).toHaveBeenCalledWith("Members");
});

it("cancels only after asking, and can go on", () => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  const save = vi.fn();
  render(<SettingsSubscriptionScreen onSave={save} />);
  fireEvent.click(screen.getByRole("button", { name: "Cancel plan" }));
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByText("Cancel plan").at(-1)!.closest("button")!);
  expect(save.mock.lastCall![0].canceled).toBe(true);
  fireEvent.click(screen.getAllByText("Keep the plan").map((el) => el.closest("button")!).find((b) => !b.closest("dialog"))!);
  expect(save.mock.lastCall![0].canceled).toBe(false);
});
