import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { BreakdownChart } from "../../src/components/breakdown-chart";

const records = [{ s: "Todo", p: "High", n: 3 }, { s: "Todo", p: "Low", n: 2 }, { s: "Done", p: "High", n: "x" }, { p: "High", n: 1 }];
const dimensions = [{ key: "s", label: "Status", values: ["Todo", "Done"] }, { key: "p", label: "Priority", values: ["High", "Low"] }];

it("sums, keeps unknown values and follows the legend", () => {
  render(<BreakdownChart records={records} dimensions={dimensions} measures={[{ key: "n", label: "Points", unit: "points", field: "n" }]} />);
  expect(screen.getByRole("button", { name: "Todo: 5 points" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Done: 0 points" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "None: 1 points" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Low", pressed: true }));
  expect(screen.getByRole("button", { name: "Todo: 3 points" })).toBeTruthy();
});
it("moves through the bars with the arrows and shows the breakdown", () => {
  render(<BreakdownChart records={records} dimensions={dimensions} measures={[{ key: "c", label: "Tasks" }]} />);
  const first = screen.getByRole("button", { name: "Todo: 2" });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Done: 1" }));
  expect(screen.getByRole("status").textContent).toContain("High1100%");
});
