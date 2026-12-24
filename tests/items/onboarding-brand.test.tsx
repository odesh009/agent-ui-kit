import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { OnboardingBrandScreen } from "../../src/screens/onboarding-brand";

vi.setConfig({ testTimeout: 30_000 });

it("suggests a name, shows typing on the card, and continues with the first name first", () => {
  const go = vi.fn();
  const { container } = render(<OnboardingBrandScreen domain="blue-river.com" onContinue={go} />);
  const field = screen.getByLabelText("Names", { selector: "input" });
  const card = container.querySelector('[data-spot="card"]')!;
  expect(card.textContent).toContain("Blue River Assistant");
  fireEvent.input(field, { target: { value: "BR" } });
  expect(card.textContent).toContain("BR");
  fireEvent.keyDown(field, { key: "Enter" });
  fireEvent.submit(field.closest("form")!);
  expect(go).toHaveBeenCalledWith(["Blue River", "BR"]);
});
