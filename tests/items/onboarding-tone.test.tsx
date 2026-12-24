import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { OnboardingToneScreen } from "../../src/screens/onboarding-tone";

vi.setConfig({ testTimeout: 30_000 });

it("needs an address only while it hands over", () => {
  const go = vi.fn();
  const { container } = render(<OnboardingToneScreen onContinue={go} />);
  const email = screen.getByLabelText("Hand over to") as HTMLInputElement, next = container.querySelector("button[type=submit]") as HTMLButtonElement;
  expect(email.value).toBe("support@northwind.com");
  fireEvent.change(email, { target: { value: "nope" } });
  expect(email.getAttribute("aria-invalid")).toBe("true");
  expect(next.disabled).toBe(true);
  fireEvent.click(screen.getByRole("switch"));
  expect(email.disabled).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: "Formal" }));
  expect(container.querySelector('[data-spot="chat"]')!.textContent).toContain("Returns are accepted");
  fireEvent.click(next);
  expect(go).toHaveBeenCalledWith({ name: "Northwind Assistant", tone: "formal", length: "balanced", handover: false, email: "nope" });
});
