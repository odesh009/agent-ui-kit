import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentAnalyticsScreen, type AanModel } from "../../src/screens/agent-analytics";

vi.setConfig({ testTimeout: 30_000 });

it("sums the strip, merges makers and shows one model alone", () => {
  const model = (id: string, maker: string, runs: number, tokens: number, success: number): AanModel => ({ id, name: id, maker, runs, tokens, cost: 1, success, change: { runs: 1, tokens: 1 }, daily: [tokens / 2, tokens / 2] });
  const models = vi.fn(() => [model("A1", "Ay", 100, 1000, 1), model("A2", "Ay", 300, 3000, 0.5), model("B1", "Be", 0, 500, NaN)]);
  const { container } = render(<AgentAnalyticsScreen models={models} />);
  const strip = [...container.querySelectorAll("dd")].map((d) => d.textContent);
  expect(strip).toEqual(["400+100.0%", "62.5%", "4.5K+100.0%", "$3.00"]);
  const row = (i: number) => container.querySelectorAll<HTMLElement>("tbody button")[i];
  expect(row(0).getAttribute("aria-label")).toContain("A2, Ay: 300 runs");
  fireEvent.click(row(0));
  expect(container.querySelectorAll('ul[aria-label="Lines in the chart"] [aria-pressed="true"]')).toHaveLength(1);
  fireEvent.click(row(0));
  expect(container.querySelectorAll('ul[aria-label="Lines in the chart"] [aria-pressed="true"]')).toHaveLength(3);
  fireEvent.click(screen.getByText("Makers"));
  expect(row(0).getAttribute("aria-label")).toContain("Ay, A1, A2: 400 runs, 4K tokens");
  fireEvent.click(screen.getByText("7 days"));
  expect(models).toHaveBeenLastCalledWith("7d");
});
