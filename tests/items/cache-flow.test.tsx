import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { CacheFlow } from "../../src/components/cache-flow";

it("weighs the hit rate by traffic and follows one source", () => {
  render(<CacheFlow sources={[{ id: "a", name: "Chat", rate: 300, hitRate: 0.8 }, { id: "b", name: "API", rate: 100, hitRate: 0.4 }, { id: "x", name: "Bad", rate: NaN, hitRate: 2 }]} models={[{ id: "m", name: "Fast", share: 3, errorRate: 0.1 }]} previousHitRate={0.65} />);
  expect(screen.getByRole("img", { name: /70\.0% answered from the cache\. Chat 300 a second, API 100 a second.*120 a second go to a model, 12 fail/ })).toBeTruthy();
  expect(screen.getByText(/\+5\.0 pts/)).toBeTruthy();
  const chip = screen.getByRole("button", { name: /API/ });
  fireEvent.click(chip);
  expect(chip.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("of API from the cache")).toBeTruthy();
  expect(screen.getByText("60 a second")).toBeTruthy();
});
it("puts the smallest of many sources together", () => {
  render(<CacheFlow sources={Array.from({ length: 9 }, (_, i) => ({ id: `${i}`, name: `S${i}`, rate: i + 1, hitRate: 0.5 }))} models={[]} />);
  expect(screen.getByRole("button", { name: /4 others/ })).toBeTruthy();
});
