import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { EvalsScreen } from "../../src/screens/evals";

vi.setConfig({ testTimeout: 30_000 });
const make = (id: string, passed: boolean[]) => ({ id, name: `Case ${id}`, tag: "T", input: "in", expected: "out", got: "bad", passed });

it("counts, filters, opens a case and takes the results of a run", async () => {
  const cases = [make("a", [false, true]), make("b", [true, false])];
  const run = vi.fn(async () => ({ a: true, b: true }));
  const { container } = render(<EvalsScreen cases={cases} onRun={run} />);
  const rows = () => container.querySelectorAll<HTMLElement>("[data-row]");
  expect(container.querySelector(".ax-evals-stats")!.textContent).toContain("50%");
  fireEvent.keyDown(rows()[1], { key: "Enter" });
  expect(container.querySelector(".ax-evals-more")!.textContent).toContain("bad");
  fireEvent.click(screen.getByText("Failed", { selector: '[role="radiogroup"] *' }));
  expect(rows()).toHaveLength(1);
  await act(async () => { fireEvent.click(screen.getByText("Run eval")); });
  expect(run).toHaveBeenCalledTimes(1);
  expect(container.querySelector(".ax-evals-stats")!.textContent).toContain("100%");
  expect(rows()).toHaveLength(0);
});
