import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { JudgeBracket } from "../../src/components/judge-bracket";

const contenders = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase(), output: `text ${id}` }));
it("moves winners on, ignores impossible verdicts and offers the winner", () => {
  const onPick = vi.fn();
  const { rerender } = render(<JudgeBracket contenders={contenders} verdicts={{ "0:0": { winner: "b" }, "0:1": { winner: "a" } }} onPick={onPick} />);
  expect(screen.getByRole("button", { name: "Final: B against open. Not judged yet" })).toBeTruthy();
  rerender(<JudgeBracket contenders={contenders} verdicts={{ "0:0": { winner: "b" }, "0:1": { winner: "c" }, "1:0": { winner: "c", reason: "Clear" } }} onPick={onPick} />);
  fireEvent.click(screen.getByText("Use C"));
  expect(onPick).toHaveBeenCalledWith(contenders[2]);
  const first = screen.getByRole("button", { name: /^Semifinals, match 1/ });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowDown" });
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
  expect(document.activeElement!.getAttribute("aria-label")).toBe("Final: B against C. C won");
});
