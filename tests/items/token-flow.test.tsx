import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { TokenFlow } from "../../src/components/token-flow";

const props = {
  sources: [{ id: "s", label: "System" }, { id: "t", label: "Tools", kind: "tool" as const }], models: [{ id: "m", label: "Model", price: 10 }], outcomes: [{ id: "d", label: "Delivered" }],
  links: [{ from: "s", to: "m", tokens: 1000 }, { from: "t", to: "m", tokens: 2000 }, { from: "t", to: "m", tokens: 1000 }, { from: "s", to: "d", tokens: 99999 }, { from: "m", to: "d", tokens: 4000 }, { from: "m", to: "x", tokens: 5 }],
};
it("adds up pairs, leaves out links that skip a column and prices tokens by the model", () => {
  render(<TokenFlow {...props} previous={{ tokens: 5000 }} />);
  expect(screen.getByRole("button", { name: /^Tools/ }).getAttribute("aria-label")).toBe("Tools, 3K tokens, $0.03, 75% of all - to Model 3K");
  expect(screen.getByRole("button", { name: /^Model/ }).getAttribute("aria-label")).toContain("4K tokens, $0.04, 100% of all, $0.01 / 1K - to Delivered 4K");
  expect(screen.getByText(/−20%/)).toBeTruthy();
});
it("walks the cards with the arrows", () => {
  render(<TokenFlow {...props} />);
  const first = screen.getByRole("button", { name: /^System/ });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Model/);
  fireEvent.keyDown(document.activeElement!, { key: "End" });
  expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Delivered/);
  fireEvent.click(document.activeElement!);
  expect(screen.getByRole("dialog", { hidden: true }).textContent).toContain("In fromModel");
});
