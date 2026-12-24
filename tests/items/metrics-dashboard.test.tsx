import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MetricsDashboard } from "../../src/blocks/metrics-dashboard";

const data = Array.from({ length: 14 }, (_, i) => ({ date: new Date(2026, 0, i + 1), revenue: i < 7 ? 100 : i === 9 ? NaN : 200, orders: 10, refunded: i < 7 ? 2 : 1 }));
it("sums the period, compares with the one before and picks a metric by arrow", () => {
  const onExport = vi.fn();
  render(<MetricsDashboard data={data} defaultRange="7d" onExport={onExport} products={[]} />);
  const revenue = screen.getByRole("tab", { name: "Revenue, $1,200, up 71.4%" });
  expect(screen.getByRole("tab", { name: "Refund rate, 10.0%, down 50%" })).toBeTruthy();
  revenue.focus();
  fireEvent.keyDown(revenue, { key: "ArrowRight" });
  expect(screen.getByRole("tab", { name: /^Orders/ }).getAttribute("aria-selected")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Export" }));
  expect(onExport).toHaveBeenCalledWith("7d", "orders");
  expect(screen.getByText("No products sold yet")).toBeTruthy();
});
it("shows no change without a period before", () => {
  render(<MetricsDashboard data={data} defaultRange="30d" />);
  expect(screen.getByRole("tab", { name: "Revenue, $1,900" })).toBeTruthy();
});
