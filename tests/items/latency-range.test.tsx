import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { LatencyRange } from "../../src/components/latency-range";

it("walks the hours and says what is above the target; skips broken points", () => {
  render(<LatencyRange target={1000} points={[{ label: "08", p50: 400, p95: 900 }, { label: "09", p50: NaN, p95: 5 }, { label: "10", p50: 500, p95: 1500, runs: 12 }]} />);
  const chart = screen.getByRole("group");
  fireEvent.keyDown(chart, { key: "End" });
  expect(document.getElementById(chart.getAttribute("aria-describedby")!)!.textContent).toBe("10, now: p50 500ms, p95 1.5s, 12 runs, above the target");
  fireEvent.keyDown(chart, { key: "ArrowLeft" });
  expect(screen.getByRole("status").textContent).toBe("08: p50 400ms, p95 900ms");
  fireEvent.keyDown(chart, { key: "Escape" });
  expect(chart.hasAttribute("aria-describedby")).toBe(false);
});
