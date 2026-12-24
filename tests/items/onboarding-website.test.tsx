import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { onboardingBrand, onboardingDomain, OnboardingWebsiteScreen } from "../../src/screens/onboarding-website";

vi.setConfig({ testTimeout: 30_000 });

it("cleans domains and makes names from them", () => {
  expect(onboardingDomain(" https://www.Blue-River.co.uk/about?x=1 ")).toBe("blue-river.co.uk");
  expect(onboardingBrand("blue-river.co.uk")).toBe("Blue River");
  expect(onboardingBrand("docs.northwind.com")).toBe("Northwind");
  expect(onboardingBrand("")).toBe("");
});

it("adds with Enter, explains what is wrong, and continues from the empty field", () => {
  const go = vi.fn();
  render(<OnboardingWebsiteScreen onContinue={go} />);
  const field = screen.getByLabelText("Websites", { selector: "input" }) as HTMLInputElement;
  fireEvent.change(field, { target: { value: "nonsense" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(field.getAttribute("aria-invalid")).toBe("true");
  fireEvent.change(field, { target: { value: "https://www.northwind.com/shop" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(go).not.toHaveBeenCalled();
  fireEvent.submit(field.closest("form")!);
  expect(go).toHaveBeenCalledWith(["northwind.com"]);
});

it("types a demo text once", () => {
  vi.useFakeTimers();
  const { container } = render(<OnboardingWebsiteScreen autoType="acme.com" />);
  act(() => { vi.advanceTimersByTime(4000); });
  vi.useRealTimers();
  expect(container.querySelector("form")!.textContent).toContain("acme.com");
  expect((container.querySelector("button[type=submit]") as HTMLButtonElement).disabled).toBe(false);
});
