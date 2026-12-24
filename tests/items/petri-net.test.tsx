import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PetriNet, type PetriPlace, type PetriTransition } from "../../src/components/petri-net";

const places: PetriPlace[] = [{ id: "a", label: "A", col: 0, row: 0, tokens: 1 }, { id: "b", label: "B", col: 0, row: 1, tokens: 1 }, { id: "c", label: "C", col: 2, row: 0 }, { id: "d", label: "D", col: 4, row: 0, kind: "end" }];
const steps: PetriTransition[] = [{ id: "s", label: "Step", col: 1, row: 0, inputs: ["a"], outputs: ["c"] }, { id: "j", label: "Join", col: 3, row: 0, inputs: ["c", "b"], outputs: ["d"], person: { name: "Lena" } }];
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());
const pass = (ms: number) => { for (let t = 0; t < ms; t += 50) act(() => void vi.advanceTimersByTime(50)); };

it("fires by hand only when every input is there, moving one token each", () => {
  const onFire = vi.fn();
  render(<PetriNet name="Net" places={places} transitions={steps} pace={100} onFire={onFire} />);
  fireEvent.click(screen.getByRole("button", { name: "Join, Lena, Waiting for inputs" }));
  expect(screen.queryByText("Approve")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Step, Can fire" }));
  fireEvent.click(screen.getByText("Fire"));
  expect(screen.getByRole("img", { name: "A, 0 tokens" })).toBeTruthy();
  pass(500);
  expect(screen.getByRole("img", { name: "C, 1 token" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Join, Lena, Waiting for approval" })).toBeTruthy();
  expect(onFire.mock.calls).toEqual([["s"]]);
});
it("plays the run in order, skips unknown steps and can be paused", () => {
  const onFire = vi.fn();
  render(<PetriNet name="Net" places={places} transitions={steps} run={["nope", "s", "j"]} loop={false} pace={100} onFire={onFire} />);
  pass(300);
  fireEvent.click(screen.getByText("Pause"));
  pass(3000);
  expect(onFire.mock.calls).toEqual([["s"]]);
  fireEvent.click(screen.getByText("Play"));
  pass(2000);
  expect(onFire.mock.calls).toEqual([["s"], ["j"]]);
  expect(screen.getByRole("img", { name: "D, 1 token" })).toBeTruthy();
});
