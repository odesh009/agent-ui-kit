import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { DecisionPipeline } from "../../src/components/decision-pipeline";

it("sums the calls, marks skipped steps and opens a tray", () => {
  const { container } = render(<DecisionPipeline autoPlay={false} steps={[{ id: "a", label: "A", kind: "extract" }, { id: "b", label: "B", kind: "own" }, { id: "c", label: "C", kind: "route" }]}
    runs={[{ id: "1", title: "T", results: { a: { value: "38", wire: "n: 38", ms: 0.4, cost: 0.00002 }, c: { value: "x", ms: 1, cost: 0.00004 } }, action: { label: "Go", status: "Done" } }]} />);
  expect(container.querySelector("[role=status]")!.textContent).toBe("T: Go, Done – 2 calls in 1.40 ms for $0.00006");
  const b = screen.getByRole("button", { name: /^B/ });
  expect(b.textContent).toContain("skipped");
  fireEvent.click(b);
  expect(b.getAttribute("aria-expanded")).toBe("true");
  expect(document.getElementById(b.getAttribute("aria-controls")!)!.textContent).toContain("n: 38");
  fireEvent.keyDown(b, { key: "Escape" });
  expect(b.getAttribute("aria-expanded")).toBe("false");
});
