import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ExperimentCard } from "../../src/components/experiment-card";

const props = {
  title: "Copy test",
  metrics: [{ id: "c", label: "Conversion" }, { id: "b", label: "Bounce", lowerIsBetter: true }],
  variants: [{ id: "a", key: "A", name: "Old", control: true, values: { c: 4, b: 40 } }, { id: "b", key: "B", name: "New", values: { c: 5, b: 37 } }],
};
it("opens, picks and takes back a winner, runs the action, closes with Escape", () => {
  const onWinnerChange = vi.fn(), onClick = vi.fn();
  render(<ExperimentCard {...props} onWinnerChange={onWinnerChange} action={{ label: (v) => `Ship ${v.key}`, onClick }} />);
  const head = screen.getByRole("button", { name: "Copy test, B is ahead in Conversion, +25.0%" });
  fireEvent.click(head);
  expect(head.getAttribute("aria-expanded")).toBe("true");
  const b = screen.getByRole("radio", { name: /^B, New: 5, \+25\.0% against/ });
  fireEvent.click(b);
  fireEvent.click(screen.getByRole("button", { name: "Ship B" }));
  expect(onClick).toHaveBeenCalledWith(props.variants[1]);
  fireEvent.click(b);
  expect(onWinnerChange.mock.calls.flat()).toEqual(["b", null]);
  fireEvent.keyDown(b, { key: "Escape" });
  expect(head.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(head);
});
it("counts a drop as the lead when lower is better", () => {
  const { container } = render(<ExperimentCard {...props} metric="b" defaultOpen />);
  expect(container.querySelector("[data-tone='good']")!.textContent).toBe("−7.5%");
});
