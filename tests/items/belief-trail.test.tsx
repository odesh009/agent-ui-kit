import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { BeliefTrail } from "../../src/components/belief-trail";

it("works out how far each source moved it, then the verdict", () => {
  const sources = [{ id: "a", title: "One", belief: 68 }, { id: "b", title: "Two", belief: NaN }, { id: "a", title: "Twice", belief: 1 }];
  const { rerender } = render(<BeliefTrail sources={sources} expected={3} />);
  expect(screen.getByRole("status").textContent).toBe("Reading 3/3");
  expect(screen.getByText(/moved 18 toward Yes/)).toBeTruthy();
  expect(screen.getByText(/68% Yes after it, not moved/)).toBeTruthy();
  rerender(<BeliefTrail sources={[...sources, { id: "c", title: "Three", belief: 9 }]} expected={3} />);
  expect(screen.getByRole("status").textContent).toBe("No · 91%");
});
