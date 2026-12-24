import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentCrew, type CrewAgent } from "../../src/components/agent-crew";

const root: CrewAgent = { id: "l", name: "Lead", status: "active", context: Number.NaN, children: [{ id: "c", name: "Coder", status: "active", activity: "Editing cart.ts", context: 0.38, cost: 0.004, started: Date.now() + 9e6 }, { id: "w", name: "Writer", status: "waiting", context: 7 }] };
it("names the cards, walks them and steers from the details", () => {
  const onSteer = vi.fn();
  render(<AgentCrew root={root} onSteer={onSteer} />);
  const cards = screen.getAllByRole("treeitem");
  expect(cards.map((c) => c.getAttribute("aria-label"))).toEqual(["Lead: Working", "Coder: Working, Editing cart.ts, context 38%", "Writer: Needs you, context 100%"]);
  fireEvent.keyDown(cards[0], { key: "End" });
  expect(document.activeElement).toBe(cards[2]);
  fireEvent.keyDown(cards[1], { key: "Enter" });
  expect(document.querySelector("[role=dialog][aria-label=Coder]")!.textContent).toContain("0s · <$0.01");
  fireEvent.click(screen.getByText("Message"));
  fireEvent.change(screen.getByLabelText("Message to Coder"), { target: { value: "Add a test" } });
  fireEvent.submit(screen.getByLabelText("Message to Coder").closest("form")!);
  expect(onSteer).toHaveBeenCalledWith(root.children![0], "message", "Add a test");
});
it("announces only new handoffs", () => {
  const first = { id: "1", from: "l", to: "c", label: "old" };
  const { rerender } = render(<AgentCrew root={root} handoffs={[first]} />);
  expect(screen.getByRole("status").textContent).toBe("");
  rerender(<AgentCrew root={root} handoffs={[first, { id: "2", from: "c", to: "w", label: "Guard empty carts" }]} />);
  expect(screen.getByRole("status").textContent).toBe("Coder handed to Writer: Guard empty carts");
});
