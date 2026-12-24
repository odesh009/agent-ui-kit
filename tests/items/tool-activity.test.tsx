import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ToolActivity } from "../../src/components/tool-activity";

it("sums today and the whole time, and walks the dots with the arrows", () => {
  const { container } = render(<ToolActivity tools={[{ id: "a", name: "Search" }, { id: "b", name: "Code" }]} days={[{ label: "1", counts: { a: 1000, b: NaN } }, { label: "2", counts: { a: 5, b: 7, gone: 99 } }]} />);
  expect(container.textContent).toContain("12 calls today");
  expect(container.textContent).toContain("1,012 in 2 days · 2 tools");
  const dot = screen.getByRole("button", { name: "Search, today: 5 calls" });
  expect(screen.getAllByRole("button").filter((b) => b.tabIndex === 0)).toEqual([dot]);
  dot.focus();
  fireEvent.keyDown(dot, { key: "ArrowLeft" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Search, day 1: 1,000 calls");
  fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Code, day 1: 0 calls");
});
