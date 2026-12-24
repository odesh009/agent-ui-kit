import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ReasoningSummary } from "../../src/components/reasoning-summary";

it("adds up the time per kind, survives broken data and opens one part at a time", () => {
  render(<ReasoningSummary steps={[{ id: "1", kind: "search", ms: 1800, model: "m" }, { id: "2", kind: "search", ms: 1200 }, { id: "3", kind: "odd", ms: NaN }]}
    models={[{ id: "m", name: "Opus", role: "Researching", effort: "high", cost: 0.12 }]} sources={[{ name: "Docs" }]} sourceCount={24} />);
  expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Searching 3.0s, odd 0ms");
  expect(screen.getByRole("status").textContent).toBe("Reasoned for 3.0s, 3 steps");
  const model = screen.getByRole("button", { name: "Opus, Researching, 1.8s, high effort" });
  const steps = screen.getByRole("button", { name: "3 steps" });
  fireEvent.click(model);
  expect(model.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(steps);
  expect(model.getAttribute("aria-expanded")).toBe("false");
  fireEvent.keyDown(steps, { key: "Escape" });
  expect(steps.getAttribute("aria-expanded")).toBe("false");
  expect(screen.getByRole("button", { name: "24 sources" })).toBeTruthy();
});
