import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ModelFit } from "../../src/components/model-fit";
import { ModelPull } from "../../src/components/model-pull";
import { InferenceTrace } from "../../src/components/inference-trace";

it("ModelFit estimates the memory and follows the quantization", () => {
  const onQuantChange = vi.fn();
  render(<ModelFit machine={{ name: "Mac", total: 36, free: 28 }} models={[{ id: "a", name: "Small", params: 8 }, { id: "b", name: "Big", params: 32, sizes: { q4: 20 } }, { id: "a", name: "Twice", params: 1 }]} onQuantChange={onQuantChange} />);
  expect(screen.getByText("Small, 8 billion parameters, needs 4.6 of 28.0 GB free: Runs fast")).toBeTruthy();
  expect(screen.getByText("Big, 32 billion parameters, needs 20.0 of 28.0 GB free: Runs well")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Q8" }));
  expect(onQuantChange).toHaveBeenCalledWith("q8");
  expect(screen.getByText("1 of 2 models run on this machine at Q8")).toBeTruthy();
});
it("ModelPull derives the layer states, clamps and marks the step", () => {
  const layers = [{ id: "1", label: "Weights", size: 100, done: 250 }, { id: "2", label: "License", size: 100, done: 0 }, { id: "3", label: "Config", size: 100, done: 40 }];
  const { rerender } = render(<ModelPull model={{ name: "M" }} layers={layers} phase="pulling" speed={480e6} eta={8} />);
  expect(screen.getByText("100% of 100 B, Downloaded")).toBeTruthy();
  expect(screen.getByText("0% of 100 B, Queued")).toBeTruthy();
  expect(screen.getByText("480 MB/s · 8s left")).toBeTruthy();
  const onRun = vi.fn();
  rerender(<ModelPull model={{ name: "M" }} layers={layers} phase="ready" onRun={onRun} />);
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  expect(onRun).toHaveBeenCalledOnce();
});
it("InferenceTrace runs open steps up to now and lets later ones wait", () => {
  const steps = [{ id: "a", label: "Load", start: -5, end: 800 }, { id: "b", label: "Decode", start: 800 }, { id: "c", label: "Save", start: 5000 }];
  const { rerender } = render(<InferenceTrace model={{ name: "M" }} steps={steps} now={2000} />);
  expect(screen.getByRole("status").textContent).toBe("Generating");
  expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Load800ms", "Decode1.2sstill running", "SaveWaiting"]);
  rerender(<InferenceTrace model={{ name: "M" }} steps={steps.slice(0, 1)} />);
  expect(screen.getByRole("status").textContent).toBe("Done");
});
