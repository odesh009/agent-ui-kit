import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentRouter, type RouterRequest } from "../../src/components/agent-router";

const router = { id: "router", name: "Router" }, agents = [{ id: "b", name: "Billing", queue: 2 }, { id: "t", name: "Tech" }, { id: "h", name: "Lead", human: true }];
const requests: RouterRequest[] = [{ id: "1", title: "Refund", from: "maria", status: "routed", to: "b", confidence: 0.94, scores: { b: 0.94, t: 0.12 }, reason: "A double charge" }, { id: "2", title: "Odd", status: "routing" }, { id: "3", title: "Lost", status: "routed", to: "gone" }];
it("explains a request and sends it elsewhere", () => {
  const onReroute = vi.fn(), onSelect = vi.fn();
  render(<AgentRouter router={router} agents={agents} requests={requests} onReroute={onReroute} onSelect={onSelect} />);
  expect(screen.getByRole("button", { name: "Billing, Idle, 3 in line" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Refund, from maria: Routed, to Billing, 94% sure" }));
  expect(onSelect).toHaveBeenCalledWith(requests[0]);
  expect(screen.getByText("A double charge", { exact: false })).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Send to Tech, 12%"));
  expect(onReroute).toHaveBeenCalledWith(requests[0], "t");
});
it("announces where a request went and keeps one tab stop", () => {
  const { rerender } = render(<AgentRouter layout="columns" router={router} agents={agents} requests={requests} />);
  rerender(<AgentRouter layout="columns" router={router} agents={agents} requests={requests.map((r) => (r.id === "2" ? { ...r, status: "escalated", to: "h" } : r))} />);
  expect(screen.getByRole("status").textContent).toBe("Odd needs Lead");
  expect(screen.getAllByRole("button").filter((b) => b.tabIndex === 0)).toHaveLength(1);
});
