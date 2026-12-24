import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ComputerUse } from "../../src/components/computer-use";

const steps = [{ id: "a", label: "Open" }, { id: "b", label: "Type" }, { id: "b", label: "Twice" }];
const list = () => screen.getAllByRole("listitem").map((l) => l.textContent);
it("reads each step's state and swaps the button without losing the focus", () => {
  const props = { steps, onTakeOver: () => {}, onHandBack: () => {} };
  const { rerender } = render(<ComputerUse {...props} current={1} cursor={{ x: NaN, y: 400 }} />);
  expect(list()).toEqual(["Open, done", "Type, in progress"]);
  const button = screen.getByRole("button", { name: "Take over" });
  button.focus();
  rerender(<ComputerUse {...props} current={1} control="you" />);
  expect(screen.getByRole("status").textContent).toBe("You're in control");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Hand back" }));
  rerender(<ComputerUse {...props} current={99} />);
  expect(screen.getByRole("status").textContent).toBe("Done");
  expect(screen.queryByRole("button")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("region"));
});
