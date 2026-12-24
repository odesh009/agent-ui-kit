import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TrendChart, niceScale } from "../../src/components/trend-chart";

it("reads points with the arrow keys and reports them", () => {
  const onIndexChange = vi.fn();
  render(<TrendChart label="Spend" labels={["Mon", "Tue", "Wed"]} series={[{ label: "Cost", values: [1200, null, 3] }]} onIndexChange={onIndexChange} />);
  const chart = screen.getByRole("group", { name: "Spend" });
  fireEvent.keyDown(chart, { key: "Home" });
  expect(screen.getByRole("status").textContent).toBe("MonCost1.2K");
  fireEvent.keyDown(chart, { key: "ArrowRight" });
  expect(screen.getByRole("status").textContent).toBe("TueCost–");
  fireEvent.keyDown(chart, { key: "Escape" });
  expect(onIndexChange.mock.calls.map((c) => c[0])).toEqual([0, 1, null]);
});
it("shows the empty text for zeros, but draws 0%", () => {
  const props = { labels: ["a", "b"], series: [{ label: "x", values: [0, 0] }] };
  const { rerender } = render(<TrendChart {...props} />);
  expect(screen.getByText("No data yet")).toBeTruthy();
  rerender(<TrendChart {...props} format={(n) => `${n}%`} />);
  expect(screen.queryByText("No data yet")).toBeNull();
});
it("picks round axes", () => {
  expect(niceScale(0, 610).ticks).toEqual([0, 250, 500, 750]);
  expect(niceScale(-3, 7).ticks).toEqual([-5, 0, 5, 10]);
  expect(niceScale(5, 5).ticks.every(Number.isFinite)).toBe(true);
});
