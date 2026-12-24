import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { OnboardingReadyScreen } from "../../src/screens/onboarding-ready";

vi.setConfig({ testTimeout: 30_000 });

it("sums up the answers and sends Edit to the right step", () => {
  const edit = vi.fn(), finish = vi.fn();
  const { rerender } = render(<OnboardingReadyScreen domains={["blue-river.com"]} handoverTo="" onFinish={finish} />);
  expect(screen.getByText("Nobody – it answers itself")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Edit/ })).toBeNull();
  rerender(<OnboardingReadyScreen domains={["blue-river.com"]} onEdit={edit} onFinish={finish} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit names" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit voice" }));
  expect(edit.mock.calls).toEqual([[2], [3]]);
  fireEvent.click(screen.getByText("Open dashboard"));
  expect(finish).toHaveBeenCalledOnce();
});
