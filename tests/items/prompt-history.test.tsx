import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PromptHistory, type PromptTurn } from "../../src/components/prompt-history";

const turns: PromptTurn[] = [{ id: "a", prompt: "Draft" }, { id: "b", parent: "a", prompt: "Shorter" }, { id: "c", parent: "a", prompt: "Playful" }];

it("edits in place, sends only changes and moves on to the new version", () => {
  const onEdit = vi.fn();
  const { rerender } = render(<PromptHistory turns={turns} onEdit={onEdit} />);
  fireEvent.click(screen.getByRole("button", { name: /Playful, version 2/ }));
  const input = screen.getByRole("textbox");
  expect(screen.getByRole("button", { name: "Send" })).toHaveProperty("disabled", true);
  fireEvent.change(input, { target: { value: "Formal" } });
  fireEvent.submit(input.closest("form")!);
  expect(onEdit).toHaveBeenCalledWith(turns[2], "Formal");
  rerender(<PromptHistory turns={[...turns, { id: "d", parent: "a", prompt: "Formal" }]} onEdit={onEdit} />);
  expect(document.activeElement?.getAttribute("aria-label")).toMatch(/Formal, version 3/);
});

it("opens versions left behind and walks with the arrows", () => {
  const onOpen = vi.fn();
  render(<PromptHistory turns={turns} onOpen={onOpen} />);
  const left = screen.getByRole("button", { name: /Shorter.*you left/ });
  fireEvent.click(left);
  expect(onOpen).toHaveBeenCalledWith(turns[1]);
  left.focus();
  fireEvent.keyDown(left, { key: "Home" });
  expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Draft/);
});
