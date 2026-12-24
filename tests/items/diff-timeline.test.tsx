import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { DiffTimeline } from "../../src/components/diff-timeline";

it("hides later edits, adds up the rest and steps with the keys", () => {
  const { container } = render(<DiffTimeline agent={{ id: "a", name: "A" }} elapsed={50} edits={[{ at: 60, file: "z.ts", added: 9, removed: 9 }, { at: 40, file: "b.ts", added: 2, removed: 3 }, { at: 10, file: "a.ts", added: 1200, removed: 0 }]} />);
  expect(container.querySelector(".ax-diff-timeline__total")!.textContent).toContain("1,202");
  expect(screen.getByRole("status").textContent).toBe("2 files in 2 edits");
  const chart = screen.getByRole("group");
  const card = () => container.querySelector(".ax-diff-timeline__card")?.textContent;
  fireEvent.keyDown(chart, { key: "ArrowRight" });
  expect(card()).toContain("a.ts0:10+1,200");
  fireEvent.keyDown(chart, { key: "End" });
  expect(card()).toContain("b.ts0:40+2 −3");
  fireEvent.keyDown(chart, { key: "Escape" });
  expect(card()).toBeUndefined();
});
