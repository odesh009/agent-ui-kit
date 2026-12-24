import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ResponseStream } from "../../src/components/response-stream";

it("holds back a half word, splits at bends and reads whole sentences", () => {
  const { container, rerender } = render(<ResponseStream text="It works. Now the sec" status="streaming" bends={[{ at: 9, text: "Shorter" }]} />);
  expect(container.textContent).not.toContain("sec");
  expect(screen.getByRole("separator").getAttribute("aria-label")).toBe("Steered: Shorter");
  expect(screen.getAllByRole("status")[0].textContent).toBe("It works.");
  rerender(<ResponseStream text="It works. Now the second" status="failed" error="Timed out." />);
  expect(container.textContent).toContain("second");
  expect(screen.getAllByRole("status")[1].textContent).toBe("Answer failed. Timed out.");
});

it("stops on Escape, but not from a text field", () => {
  const onStop = vi.fn();
  render(<><input aria-label="Message" /><ResponseStream text="Hi" status="streaming" onStop={onStop} /></>);
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
  expect(onStop).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(onStop).toHaveBeenCalledTimes(1);
});
