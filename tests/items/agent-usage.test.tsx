import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentUsageScreen } from "../../src/screens/agent-usage";

vi.setConfig({ testTimeout: 30_000 });

it("says when the budget would be passed and reads the curve day by day", () => {
  const { container } = render(<AgentUsageScreen days={[20, 30, 10]} daysInMonth={10} budget={100} currency="USD" projects={[]} models={[]} notes={[]} />);
  expect(container.querySelector(".ax-agent-usage-line")!.textContent).toBe("At this pace you pass $100 on Nov 5 and end near $200");
  const curve = container.querySelector<HTMLElement>('.ax-agent-usage-curve')!;
  fireEvent.keyDown(curve, { key: "ArrowLeft" });
  fireEvent.keyDown(curve, { key: "ArrowLeft" });
  expect(curve.querySelector(".ax-agent-usage-tip")!.textContent).toContain("$30.00 on Nov 2$50.00 so far");
  fireEvent.keyDown(curve, { key: "Escape" });
  expect(curve.querySelector(".ax-agent-usage-tip")).toBeNull();
});

it("survives odd numbers", () => {
  const { container } = render(<AgentUsageScreen days={[NaN, 0]} budget={0} currency="??" projects={[{ id: "a", name: "A", amount: NaN, last: 0 }]} />);
  expect(container.textContent).not.toContain("NaN");
});
