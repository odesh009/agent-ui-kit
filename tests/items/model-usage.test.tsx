import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ModelUsage } from "../../src/components/model-usage";
import { TokenForecast } from "../../src/components/token-forecast";

it("ModelUsage sums valid numbers and shows a company's card and tasks", () => {
  render(<ModelUsage companies={[{ id: "a", name: "Acme", models: [{ id: "1", name: "One", usage: { tokens: 3000, cost: 2 }, tasks: { code: { tokens: 3000 } } }, { id: "2", name: "Two", usage: { tokens: 1 } }] }, { id: "b", name: "Bolt", models: [{ id: "3", name: "Three", usage: { tokens: NaN }, tasks: { odd: { tokens: 1000 } } }] }]} previous={{ tokens: 1500 }} />);
  expect(screen.getByText("+100%")).toBeTruthy();
  const bar = screen.getByRole("button", { name: "Acme: 3K" });
  fireEvent.focus(bar);
  expect(screen.getByRole("tooltip").textContent).toContain("Two1<1%");
  expect(screen.getByRole("list", { name: "Acme went into" }).textContent).toBe("Code3K100%odd00%");
  fireEvent.keyDown(bar, { key: "Escape" });
  expect(screen.getByRole("list", { name: "All models went into" }).textContent).toBe("Code3K75%odd1K25%");
});
it("TokenForecast reads used weeks and the range of a forecast", () => {
  render(<TokenForecast title="Tokens" points={[{ label: "W1", value: 1e6 }, { label: "W2", value: 2e6 }, { label: "W3", forecast: 3e6, low: 2.8e6, high: 3.5e6 }]} events={[{ at: 0, label: "Claude added" }, { at: 9, label: "Lost" }]} />);
  expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Claude added, W1, +100% since"]);
  fireEvent.keyDown(screen.getByRole("group"), { key: "End" });
  expect(screen.getByRole("status").textContent).toBe("W3Forecast3M tokensLikely2.8M–3.5MPossible2.6M–4M");
});
