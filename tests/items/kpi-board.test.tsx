import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { KpiBoard } from "../../src/blocks/kpi-board";

it("sums series, leaves out a change from zero and picks the singular unit", () => {
  const labels = ["a", "b"];
  render(<KpiBoard ranges={[{ id: "x", label: "X" }]} data={{ x: { stats: [{ id: "s", label: "Sales", labels, values: [2, NaN], previous: 0 }, { id: "t", label: "Churn", labels, values: [1, 1], previous: 4 }], focus: { id: "f", label: "Plan", labels, values: [1, 0], unit: "licenses" } } }} />);
  expect(screen.getByText("1 license", { selector: ".ax-sr" })).toBeTruthy();
  expect(screen.getAllByText(/50%/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/Infinity|NaN|\+0%/)).toBeNull();
});
