import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { BrandRegionsScreen } from "../../src/screens/brand-regions";

vi.setConfig({ testTimeout: 30_000 });
const region = (id: string, name: string, visibility: number, sov: number) => ({ id, name, visibility, sov, sentiment: 50, change: { visibility: 1, sov: -2, sentiment: 0 } });

it("ranks by the measure and lights up the country under the focus", () => {
  const tab = vi.fn();
  const { container } = render(<BrandRegionsScreen brand="Aster" onTab={tab} regions={[region("840", "United States", 20, 60), region("076", "Brazil", 40, 10)]} />);
  const rows = () => [...container.querySelectorAll<HTMLElement>(".ax-brand-regions-side li button")];
  expect(rows().map((r) => r.getAttribute("aria-label"))).toEqual(["Brazil, Visibility 40.0%, up 1.0 points", "United States, Visibility 20.0%, up 1.0 points"]);
  rows()[0].focus();
  fireEvent.keyDown(rows()[0], { key: "ArrowDown" });
  expect(document.activeElement).toBe(rows()[1]);
  expect(container.querySelector(".ax-brand-regions-tip")!.textContent).toContain("United States");
  expect(container.querySelectorAll("path[data-on]")).toHaveLength(1);
  fireEvent.click([...container.querySelectorAll<HTMLElement>('[role="radio"], [role="radiogroup"] button')].find((b) => b.textContent === "Share")!);
  expect(rows()[0].getAttribute("aria-label")).toBe("United States, Share of voice 60.0%, down 2.0 points");
});
