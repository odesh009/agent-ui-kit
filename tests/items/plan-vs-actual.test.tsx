import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { PlanVsActual, type PlanStep } from "../../src/components/plan-vs-actual";

const steps: PlanStep[] = [{ id: "a", title: "Read", plan: 20000, start: 0, end: 30000 }, { id: "b", title: "Build", plan: 60000, deps: ["a", "gone"] }, { id: "b", title: "Twice", plan: 1 }];
it("moves what waits along with an overrun and says it in words", () => {
  const { container } = render(<PlanVsActual steps={steps} now={30000} />);
  expect(screen.getByRole("group", { name: "Read, took 0:30 of 0:20 planned, 10s late. Build waits for it" })).toBeTruthy();
  expect(screen.getByRole("group", { name: "Build, expected to start at 0:30, planned for 0:20. Waits for Read" })).toBeTruthy();
  expect(screen.getByText("10s behind")).toBeTruthy();
  fireEvent.focus(screen.getByRole("group", { name: /^Build/ }));
  expect(container.querySelectorAll(".ax-plan-vs-actual__links path")).toHaveLength(1);
});
