import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DecisionLoop } from "../../src/components/decision-loop";

it("routes by the threshold and the rules, and moves the threshold", () => {
  const onThresholdChange = vi.fn();
  const { container } = render(<DecisionLoop autoPlay={false} model={{ id: "m", name: "Model" }} actions={[{ id: "a", label: "Act" }]} onThresholdChange={onThresholdChange} defaultThreshold={0.9}
    rules={[{ id: "r", code: "x", test: (e) => e.id === "1" }]}
    events={[{ id: "1", title: "First", decision: { choice: "a", scores: { a: 0.9 } } }, { id: "2", title: "Second", decision: { choice: "a", scores: { a: 0.92 } } }]} />);
  const said = () => container.querySelector("[role=status]")!.textContent;
  expect(said()).toBe("First: Act at 0.90 → Act");
  fireEvent.click(screen.getByLabelText("Raise"));
  expect(onThresholdChange).toHaveBeenCalledWith(0.95);
  expect(said()).toBe("First: Act at 0.90 → Human review");
  fireEvent.click(screen.getByLabelText("Lower"));
  fireEvent.click(screen.getByLabelText("Next"));
  expect(said()).toBe("Second: Act at 0.92 → Human review");
});
