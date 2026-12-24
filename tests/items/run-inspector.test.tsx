import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { RunInspector, type RunSpan } from "../../src/blocks/run-inspector";

const run: RunSpan = { id: "m", name: "Main", kind: "agent", status: "done", start: 0, end: 9000, children: [
  { id: "p", name: "Plan", kind: "llm", status: "done", start: 0, end: 2000, tokensIn: 900, tokensOut: 100, cost: 0.5 },
  { id: "c", name: "Coder", kind: "agent", status: "failed", start: 2000, end: 9000, children: [{ id: "t", name: "Tests", kind: "tool", status: "failed", start: 3000, end: 8000, error: "Two fail", cost: 0.25 }, { id: "p", name: "Same id", kind: "llm", status: "done", start: 0 }] },
] };
it("sums the run or the picked agent, and opens a call until Escape", () => {
  render(<RunInspector run={run} />);
  expect(screen.queryByText("Same id")).toBeNull();
  expect(screen.getByText("$0.75")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^Coder, Failed/ }));
  expect(screen.getByText("$0.25")).toBeTruthy();
  const row = screen.getByRole("button", { name: /^Tests, .*failed$/ });
  fireEvent.click(row);
  expect(row.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("Two fail")).toBeTruthy();
  fireEvent.keyDown(row, { key: "Escape" });
  expect(row.getAttribute("aria-expanded")).toBe("false");
});
