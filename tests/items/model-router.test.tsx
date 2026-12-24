import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ModelRouter } from "../../src/components/model-router";

const models = [{ id: "a", name: "Ada", p95: 1, cost: 0.01 }, { id: "b", name: "Bo", p95: 1, cost: 0.002 }];
const strategies = [{ id: "x", label: "Even" }, { id: "y", label: "Cheap", shares: { a: 0, b: 7 } }];
it("scales shares, deploys the edited policy and counts the version up", async () => {
  let finish = () => {};
  const onDeploy = vi.fn(() => new Promise<void>((r) => { finish = r; }));
  render(<ModelRouter models={models} strategies={strategies} live={{ strategy: "x", fallback: { enabled: true, from: "gone", to: "a" } }} version={3} onDeploy={onDeploy} />);
  expect(screen.getAllByText("50%")).toHaveLength(2);
  fireEvent.click(screen.getByText("Deploy"));
  expect(onDeploy).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("radio", { name: "Cheap" }));
  expect(screen.getByText((_, el) => el?.tagName === "EM" && /67% less than live/.test(el.textContent!))).toBeTruthy();
  fireEvent.click(screen.getByText("Deploy v4"));
  expect(onDeploy).toHaveBeenCalledWith({ strategy: "y", fallback: { enabled: true, from: "a", to: "b" } });
  expect(screen.getByRole("status").textContent).toBe("Deploying");
  await act(async () => finish());
  expect(screen.getByRole("status").textContent).toBe("Live");
  expect(screen.getByText(/Policy v4/)).toBeTruthy();
});
