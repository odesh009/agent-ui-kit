import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, it, vi } from "vitest";
import { InlineDiff, type InlineDiffHandle } from "../../src/components/inline-diff";

it("decides by key, moves on, and hands the final text over", () => {
  const onChange = vi.fn(), onDone = vi.fn(), ref = createRef<InlineDiffHandle>();
  render(<InlineDiff ref={ref} original="The big cat sat on a mat." suggested="The small cat sat on the mat today." onChange={onChange} onDone={onDone} />);
  const first = screen.getByRole("button", { name: /^Suggestion 1 of 3: replace “big” with “small”/ });
  act(() => first.focus());
  fireEvent.keyDown(first, { key: "y" });
  expect(onChange).toHaveBeenLastCalledWith("The small cat sat on a mat.");
  expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Suggestion 2/);
  fireEvent.keyDown(document.activeElement!, { key: "Backspace" });
  act(() => ref.current!.acceptAll());
  expect(onDone).toHaveBeenLastCalledWith("The small cat sat on a mat today.");
  act(() => ref.current!.undo());
  expect(onChange).toHaveBeenLastCalledWith("The small cat sat on a mat.");
});
it("rejecting everything gives the original back", () => {
  const onDone = vi.fn(), text = "One two,  three\n\nfour – five.";
  render(<InlineDiff original={text} suggested="Zero two three four; six" onDone={onDone} />);
  fireEvent.click(screen.getByText("Reject all"));
  expect(onDone).toHaveBeenCalledWith(text);
});
