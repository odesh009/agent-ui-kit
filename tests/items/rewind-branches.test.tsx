import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { RewindBranches, type RewindBranch } from "../../src/components/rewind-branches";

const branches: RewindBranch[] = [
  { id: "a", name: "One", tasks: [{ id: "1", label: "Read", start: 0, end: 5, tokens: 10_000 }, { id: "2", label: "Drop", start: 5, end: 9, tokens: 4000, failed: true }], checkpoints: [{ id: "c", at: 5, label: "Read" }], result: { ok: false, label: "Broke" } },
  { id: "b", name: "Two", parent: "a", checkpoint: "c", tasks: [{ id: "3", label: "Fix", start: 5, end: 8, tokens: 6000 }], result: { ok: true, label: "Passed" } },
];

it("adds up restored and dropped context and names where a retry came from", () => {
  render(<RewindBranches branches={branches} autoPlay={false} />);
  expect(screen.getByRole("img", { name: "Context 14K of 200K tokens, 4K dropped by a rewind" })).toBeTruthy();
  expect(screen.getByRole("img", { name: "Context 16K of 200K tokens, 10K restored" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Two, from checkpoint Read of One, succeeded: Passed" })).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("Run ended: Two, Passed");
});
