import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ConfidenceGate } from "../../src/components/confidence-gate";

const decisions = [{ id: "a", score: 0.6, correct: false }, { id: "b", score: 0.85, correct: true }, { id: "c", score: 0.9, correct: false }, { id: "d", score: NaN }];
const value = (name: string) => screen.getByText(name, { selector: "dt" }).nextElementSibling!.querySelector(".ax-sr")!.textContent;
it("counts both sides of the line and moves it", () => {
  const onThresholdChange = vi.fn();
  const { rerender } = render(<ConfidenceGate decisions={decisions} onThresholdChange={onThresholdChange} />);
  const line = screen.getByRole("slider", { name: "Threshold" });
  expect(line.getAttribute("aria-valuetext")).toBe("0.85, 50% runs on its own");
  expect([value("On its own"), value("Accuracy"), value("Caught")]).toEqual(["50%", "50%", "1/2"]);
  fireEvent.change(line, { target: { value: "0.95" } });
  expect(onThresholdChange).toHaveBeenCalledWith(0.95);
  expect([value("On its own"), value("Accuracy"), value("Caught")]).toEqual(["0%", "–", "2/2"]);
  rerender(<ConfidenceGate decisions={[...decisions, { id: "e", score: 0.97, title: "Refund" }]} />);
  expect(screen.getByRole("status").textContent).toBe("Refund, 0.97: On its own");
});
