import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CriticalPath, type CriticalSpan } from "../../src/components/critical-path";

const lanes = [{ id: "a", name: "Coder" }, { id: "b", name: "Tester" }];
const spans: CriticalSpan[] = [
  { id: "1", name: "plan", lane: "a", kind: "llm", duration: 2000 },
  { id: "2", name: "code", lane: "a", kind: "llm", duration: 5000, start: 2500 },
  { id: "3", name: "lint", lane: "b", kind: "tool", duration: 1000, deps: ["1", "ghost"] },
  { id: "4", name: "test", lane: "b", kind: "tool", duration: 3000, deps: ["2"] },
];
const span = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name},`) });

it("finds the path and the slack, and keeps real waits in a what-if", () => {
  const onChange = vi.fn();
  render(<CriticalPath lanes={lanes} spans={spans} step={1000} onChange={onChange} />);
  expect(span("lint").getAttribute("aria-label")).toBe("lint, Tester, 1 s, 4.5 s slack");
  expect(span("code").getAttribute("aria-label")).toContain("on the critical path");
  span("code").focus();
  fireEvent.keyDown(span("code"), { key: "ArrowLeft", shiftKey: true });
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ end: 9500, baseEnd: 10_500, critical: ["1", "2", "4"] }));
  expect(span("code").getAttribute("aria-label")).toContain("4 s, was 5 s");
  expect(screen.getByRole("status").textContent).toBe("Run ends 1 s earlier. Critical path: plan, code, test");
  fireEvent.keyDown(span("code"), { key: "ArrowDown", altKey: true });
  expect(onChange.mock.lastCall![0].lanes["2"]).toBe("b");
  fireEvent.keyDown(span("code"), { key: "r" });
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ end: 10_500 }));
});
it("moves between lanes and survives circles", () => {
  render(<CriticalPath lanes={lanes} spans={[{ ...spans[0], deps: ["2"] }, { ...spans[1], deps: ["1"], lane: "b" }]} />);
  span("plan").focus(); fireEvent.keyDown(span("plan"), { key: "ArrowDown" });
  expect(document.activeElement).toBe(span("code"));
});
