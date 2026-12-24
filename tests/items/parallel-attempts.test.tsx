import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ParallelAttempts, type Attempt } from "../../src/components/parallel-attempts";

const attempts: Attempt[] = [{ id: "a", name: "Ada", status: "done", score: 70 }, { id: "b", name: "Bo", status: "done", score: 90 }, { id: "c", name: "Cy", status: "running", progress: NaN }, { id: "d", name: "Di", status: "failed", score: 99 }];
it("uses the best until another is picked", () => {
  const onPick = vi.fn();
  render(<ParallelAttempts attempts={attempts} onPick={onPick} />);
  expect(screen.getAllByRole("radio")).toHaveLength(2);
  expect(screen.getByRole("radio", { name: "Use Bo, score 90, best" }).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(screen.getByRole("radio", { name: "Use Ada, score 70" }));
  expect(onPick).toHaveBeenCalledWith(attempts[0]);
  expect(screen.getByRole("radio", { name: "Use Ada, score 70" }).getAttribute("aria-checked")).toBe("true");
});
it("stays with a controlled pick", () => {
  render(<ParallelAttempts attempts={attempts} picked={null} />);
  fireEvent.click(screen.getByRole("radio", { name: /Ada/ }));
  expect(screen.getAllByRole("radio").every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
});
