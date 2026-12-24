import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FlowBuilder, type FlowStep } from "../../src/components/flow-builder";

const steps: FlowStep[] = [{ id: "t", kind: "trigger", title: "T" }, { id: "a", kind: "action", title: "A" }, { id: "b", kind: "branch", title: "B", paths: [{ id: "p", label: "P", steps: [{ id: "c", kind: "action", title: "C" }] }, { id: "q", label: "Q", steps: [] }] }];
it("moves, removes, undoes and adds – into paths too", () => {
  const onStepsChange = vi.fn();
  const { container } = render(<FlowBuilder defaultSteps={steps} onStepsChange={onStepsChange} />);
  const step = (id: string) => container.querySelector<HTMLElement>(`[data-step="${id}"]`)!;
  const ids = () => [...container.querySelectorAll<HTMLElement>("[data-step]")].map((e) => e.dataset.step).join("");
  fireEvent.keyDown(step("a"), { key: "ArrowDown", altKey: true });
  expect(ids()).toBe("tbca");
  fireEvent.keyDown(step("b"), { key: "ArrowUp", altKey: true });
  expect(ids()).toBe("tbca"); // never before the trigger
  fireEvent.keyDown(step("b"), { key: "Backspace" });
  expect(ids()).toBe("tca"); // the first path moves back up
  fireEvent.keyDown(step("t"), { key: "z", metaKey: true });
  expect(ids()).toBe("tbca");
  fireEvent.click(screen.getByRole("button", { name: "Add a step at the start of Q" }));
  fireEvent.click(screen.getByRole("menuitem", { name: /^Wait/, hidden: true }));
  const next = onStepsChange.mock.lastCall![0] as FlowStep[];
  expect(next[1].paths![1].steps).toMatchObject([{ kind: "wait", title: "Wait" }]);
  expect(steps[2].paths![1].steps).toEqual([]);
});
