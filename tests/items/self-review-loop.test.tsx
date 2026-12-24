import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { SelfReviewLoop, type ReviewRound } from "../../src/components/self-review-loop";

const rounds: ReviewRound[] = [{ id: "1", draft: "drafted", critique: "Too long", score: 58 }, { id: "2", draft: "cut", phase: "reviewing" }];
const status = () => screen.getByRole("status").textContent;

it("says where it stands and ends on a pass or the last round", () => {
  const { rerender, container } = render(<SelfReviewLoop rounds={rounds} maxRounds={3} />);
  expect(status()).toBe("Round 2 · Reviewing");
  expect(container.querySelectorAll("li")).toHaveLength(3);
  expect(screen.getByText("Round 1. Writer drafted. Critic: Too long. 58 out of 100")).toBeTruthy();
  rerender(<SelfReviewLoop rounds={[rounds[0], { ...rounds[1], phase: "done", score: 90 }]} maxRounds={3} />);
  expect(status()).toBe("Passed in 2 rounds");
  rerender(<SelfReviewLoop rounds={[rounds[0], { ...rounds[1], phase: "done", score: NaN }]} maxRounds={2} />);
  expect(status()).toBe("Stopped after 2 rounds");
});
