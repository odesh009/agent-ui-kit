import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ModelCascade } from "../../src/components/model-cascade";

const tiers = [{ id: "s", name: "Small", costPer1k: 1000 }, { id: "l", name: "Large", costPer1k: 9000 }];
it("adds up every tier a request went through and compares with the baseline", () => {
  render(<ModelCascade tiers={tiers} items={[{ id: "1", tier: "s" }, { id: "1", tier: "s" }, { id: "2", tier: "gone" }, { id: "3", tier: "s" }, { id: "4", tier: "l", title: "Bill", output: { name: "total", value: "$5" } }]} />);
  expect(screen.getByText("67% of requests, 2 in all")).toBeTruthy();
  expect(screen.getByText("$12.00 for 3 requests, $15.00 or 56% less than with Large alone")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("Large answered Bill: total $5");
});
