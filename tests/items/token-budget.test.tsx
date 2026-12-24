import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { TokenBudget } from "../../src/components/token-budget";

it("averages, counts runs over the limit and walks them", () => {
  render(<TokenBudget limit={100_000} models={[{ id: "m", name: "Opus" }]} runs={[{ id: "a", label: "Run 1", tokens: 60_000 }, { id: "x", tokens: NaN }, { id: "b", label: "Run 2", model: "m", tokens: 160_000 }]} />);
  expect(screen.getByText("110k")).toBeTruthy();
  expect(screen.getByText("1 of 2 over")).toBeTruthy();
  const chart = screen.getByRole("group");
  const text = () => document.getElementById(chart.getAttribute("aria-describedby")!)!.textContent;
  fireEvent.keyDown(chart, { key: "End" });
  expect(text()).toBe("Run 2 · Opus · 160k tokens · 60k over");
  fireEvent.keyDown(chart, { key: "ArrowLeft" });
  expect(text()).toBe("Run 1 · 60k tokens");
  fireEvent.keyDown(chart, { key: "Escape" });
  expect(text()).toMatch(/^Average 110k/);
});
