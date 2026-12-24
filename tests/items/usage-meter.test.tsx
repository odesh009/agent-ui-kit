import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { UsageMeter } from "../../src/components/usage-meter";
import { CompactBreakdown } from "../../src/components/compact-breakdown";

it("warns, reaches the limit and passes the state to the button", () => {
  const onUpgrade = vi.fn();
  const { rerender } = render(<UsageMeter total={100} used={[{ label: "Chat", value: 85 }]} onUpgrade={onUpgrade} />);
  expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("85 of 100 credits");
  fireEvent.click(screen.getByRole("button", { name: "Add credits" }));
  rerender(<UsageMeter total={100} used={[{ label: "Chat", value: 120 }]} onUpgrade={onUpgrade} />);
  fireEvent.click(screen.getByRole("button", { name: "Add credits" }));
  rerender(<UsageMeter total={100} used={[{ label: "Chat", value: 12 }]} onUpgrade={onUpgrade} />);
  fireEvent.click(screen.getByRole("button", { name: "Upgrade" }));
  expect(onUpgrade.mock.calls.flat()).toEqual(["warn", "limit", "ok"]);
});
it("CompactBreakdown ranks by value and folds a part that left", () => {
  const { rerender } = render(<CompactBreakdown items={[{ label: "A", value: 1 }, { label: "B", value: 3 }]} />);
  const names = () => screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"));
  expect(names()).toEqual(["B: 3, 75%", "A: 1, 25%"]);
  rerender(<CompactBreakdown items={[{ label: "A", value: 4 }]} />);
  expect(names()).toEqual(["A: 4, 100%"]);
});
