import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { MeteringChart } from "../../src/components/metering-chart";

it("folds small parts and shows whole percentages that add up to 100", () => {
  const breakdown = [1, 1, 1, 1, 1, 1].map((value, i) => ({ label: "abcdef"[i], value }));
  const { container } = render(<MeteringChart title="Calls" live data={[{ label: "Mon", value: 5 }, { label: "Tue" }, { label: "Wed", value: 6, breakdown }]} breakdownLimit={2} />);
  fireEvent.keyDown(screen.getByRole("group"), { key: "End" });
  const shares = [...container.querySelectorAll(".ax-metering-chart__part")].map((p) => p.textContent!);
  expect(shares).toHaveLength(3);
  expect(shares[2]).toContain("Other");
  expect(shares.reduce((n, s) => n + +/(\d+)%$/.exec(s)![1], 0)).toBe(100);
  fireEvent.keyDown(screen.getByRole("group"), { key: "ArrowLeft" });
  expect(screen.getByRole("status").textContent).toBe("TueNo data");
});
