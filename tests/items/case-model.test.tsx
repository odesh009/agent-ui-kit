import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CaseModel, type CaseFile } from "../../src/components/case-model";

const file: CaseFile = {
  id: "one", name: "Claim 1", stages: [{ id: "s", label: "Intake" }], items: [{ id: "form", label: "Form" }, { id: "photos", label: "Photos", at: 500 }],
  tasks: [{ id: "read", stage: "s", label: "Read", kind: "agent", by: "Bot", entry: ["form", "photos", "ghost"], takes: 300 }, { id: "ok", stage: "s", label: "Sign off", kind: "person", by: "Mara", entry: ["read"] }, { id: "visit", stage: "s", label: "Visit", kind: "person", by: "Jo", optional: true }],
  milestones: [{ id: "end", stage: "s", label: "Closed", entry: ["ok"] }],
};
const button = (name: string) => screen.getByRole("button", { name });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IntersectionObserver", class { constructor(private cb: any) {} observe() { this.cb([{ isIntersecting: true }]); } disconnect() {} });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("starts tasks once their entry holds, waits for people and plans optional ones", () => {
  const onApprove = vi.fn(), onPlan = vi.fn();
  render(<CaseModel cases={[file]} autoApprove={false} loop={false} onApprove={onApprove} onPlan={onPlan} />);
  expect(button("Read, Bot, Waits for its entry")).toBeTruthy();
  wait(500);
  expect(button("Read, Bot, Working")).toBeTruthy();
  wait(400); wait(5000);
  fireEvent.click(button("Sign off, Mara, Needs approval"));
  fireEvent.click(screen.getByRole("button", { name: "Approve", hidden: true }));
  expect(onApprove).toHaveBeenCalledWith("ok");
  expect(button("Milestone Closed, reached")).toBeTruthy();
  fireEvent.click(button("Visit, Jo, Not planned, optional"));
  fireEvent.click(screen.getByRole("button", { name: "Plan task", hidden: true }));
  expect(onPlan).toHaveBeenCalledWith("visit");
  expect(button("Visit, Jo, Needs approval, optional")).toBeTruthy();
});
it("switches cases with the arrow keys", () => {
  const onCaseChange = vi.fn();
  render(<CaseModel cases={[file, { ...file, id: "two", name: "Claim 2" }]} onCaseChange={onCaseChange} />);
  const tab = screen.getByRole("tab", { name: "Claim 1" });
  tab.focus(); fireEvent.keyDown(tab, { key: "ArrowRight" });
  expect(onCaseChange).toHaveBeenCalledWith("two");
  expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Claim 2", selected: true }));
});
