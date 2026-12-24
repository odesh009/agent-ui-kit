import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { BlockedOnYou, type BlockedSpan } from "../../src/components/blocked-on-you";

const t = (m: number) => new Date(2026, 0, 1, 9, m).getTime();
const spans: BlockedSpan[] = [
  { id: "1", agent: "a", kind: "wait", title: "Pick", start: t(0), end: t(17) },
  { id: "2", agent: "a", kind: "wait", title: "Deploy", ask: "Go live?", start: t(45) },
  { id: "3", agent: "ghost", kind: "wait", title: "Lost", start: t(1) },
  { id: "4", agent: "a", kind: "wait", title: "Future", start: t(90) },
];
it("counts open waits and approves one from its card", () => {
  const onResolve = vi.fn();
  render(<BlockedOnYou agents={[{ id: "a", name: "Deploy agent" }]} spans={spans} now={t(60)} onResolve={onResolve} />);
  expect(screen.getByRole("status").textContent).toBe("1 waiting now");
  expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Deploy agent waited, 17m: Pick", "Deploy agent waits for you, 15m: Deploy"]);
  fireEvent.click(screen.getByRole("button", { name: /Deploy$/ }));
  expect(screen.getByRole("dialog", { hidden: true }).textContent).toContain("Go live?Asked9:45Waited15mAnsweredNot yet");
  fireEvent.click(screen.getByRole("button", { name: "Approve", hidden: true }));
  expect(onResolve).toHaveBeenCalledWith(spans[1]);
});
