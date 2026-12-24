import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DecisionTable } from "../../src/components/decision-table";

afterEach(() => { vi.useRealTimers(); });
const inputs = [{ id: "n", label: "N" }, { id: "t", label: "T" }];
const run = (hitPolicy: "F" | "C", whens: Record<string, string>[], values: Record<string, unknown>) => {
  vi.useFakeTimers();
  const onDecide = vi.fn();
  render(<DecisionTable name="X" hitPolicy={hitPolicy} pace={50} inputs={inputs} outputs={[{ id: "o", label: "O" }]} rules={whens.map((when, i) => ({ id: `r${i}`, when, then: { o: "yes" } }))} request={{ id: "1", name: "A", values }} onDecide={onDecide} />);
  for (let i = 0; i < 12; i++) act(() => { vi.advanceTimersByTime(60); });
  expect(onDecide).toHaveBeenCalledOnce();
  return onDecide.mock.calls[0][0];
};
it("collects every match of the DMN conditions", () => {
  expect(run("C", [{ n: "> 5" }, { n: "[1..5]" }, { n: "(1..5)" }, { t: '"a, b", "c"' }, { t: 'not("a")' }, { n: "-", t: "a" }, {}], { n: 5, t: "c" })).toEqual(["r1", "r3", "r4", "r6"]);
});
it("First stops at the first match; unknown values never match", () => {
  expect(run("F", [{ t: '"x"' }, { n: "= 5" }, {}], { n: 5 })).toEqual(["r1"]);
  expect(screen.getByRole("status").textContent).toBe("Rule 2 matched: yes");
});
