import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { StatCard } from "../../src/components/stat-card";

it("names a link card with the final value and the change in words", () => {
  render(<StatCard label="Spend" value={1284} change={-3.25} changeLabel="vs last week" href="#x" />);
  expect(screen.getByRole("link", { name: "Spend, 1,284, down 3.3% vs last week" })).toBeTruthy();
});
it("shows a dash for a broken number", () => {
  const { container } = render(<StatCard label="Spend" value={NaN} change={NaN} />);
  expect(container.querySelector(".ax-stat-card__value")!.textContent).toBe("––");
  expect(container.querySelector(".ax-tag")).toBeNull();
});
