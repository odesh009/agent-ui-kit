import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MissionControl, type MissionAgent } from "../../src/blocks/mission-control";
import { MissionTimeline } from "../../src/blocks/mission-timeline";

const agents = (billing: MissionAgent["status"] = "failed"): MissionAgent[] => [
  { id: "lead", name: "Support lead", status: "running", task: "Answer tickets", children: [{ id: "billing", name: "Billing", status: billing, task: "Refund Acme", error: "Card expired" }, { id: "lead", name: "Twice", status: "failed", task: "Same id" }] },
  { id: "writer", name: "Writer", status: "waiting", task: "Publish the copy", ask: "Shorter one?", started: 1000 },
];
const events = [{ id: "e", agent: "billing", at: 5000, kind: "failed" as const, title: "Refund" }, { id: "x", agent: "nobody", at: 6000, kind: "done" as const, title: "Unknown" }];
const count = (name: string) => screen.getByRole("radio", { name: new RegExp(`^${name}`) }).textContent!.replace(/\D/g, "");
const inbox = () => screen.getByRole("region", { name: /^Inbox/ });

it("applies an answer everywhere until the data says something new", () => {
  const onRetry = vi.fn(), props = { events, since: 0, now: 10_000, onRetry };
  const { rerender } = render(<MissionControl {...props} agents={agents()} />);
  expect([count("All"), count("Needs you"), count("Failed")]).toEqual(["3", "2", "1"]);
  fireEvent.click(within(inbox()).getByRole("button", { name: /Refund Acme/ }));
  fireEvent.click(within(inbox()).getByRole("button", { name: "Retry" }));
  expect(onRetry.mock.calls[0][0]).toMatchObject({ id: "billing", status: "failed" });
  expect([count("Running"), count("Failed")]).toEqual(["2", "0"]);
  expect(within(inbox()).queryByText("Refund Acme")).toBeNull();
  rerender(<MissionControl {...props} agents={agents("running")} />);
  rerender(<MissionControl {...props} agents={agents("failed")} />);
  expect(count("Failed")).toBe("1");
});
it("filters the inbox with the agents", () => {
  render(<MissionControl agents={agents()} events={events} now={10_000} />);
  fireEvent.click(screen.getByRole("radio", { name: /^Failed/ }));
  expect(within(inbox()).getByText("Refund Acme")).toBeTruthy();
  expect(screen.queryByText("Publish the copy")).toBeNull();
});
it("answers from a lane too", () => {
  const onApprove = vi.fn();
  render(<MissionTimeline agents={agents()} now={10_000} onApprove={onApprove} />);
  fireEvent.click(screen.getByRole("button", { name: /^Writer: Publish the copy, Needs you/ }));
  fireEvent.click(screen.getByRole("button", { name: "Approve" }));
  expect(onApprove.mock.calls[0][0].id).toBe("writer");
  expect(screen.getByRole("button", { name: /^Writer: Publish the copy, Running/ })).toBeTruthy();
});
it("points from a dot on the curve at its agent", async () => {
  const props = { agents: agents(), events, since: 0, now: 10_000 };
  const away = (selector: string) => [...document.querySelectorAll(selector)].map((el) => el.hasAttribute("data-away"));
  const { unmount } = render(<MissionTimeline {...props} />);
  const dot = () => document.querySelector(".ax-agent-recap [data-card='e']")!;
  fireEvent.pointerEnter(dot());
  await waitFor(() => expect(away(".ax-agent-inbox [data-card]")).toEqual([false, true]));
  expect(away(".ax-agent-lanes__name")).toEqual([true, false, true]);
  fireEvent.pointerLeave(dot());
  await waitFor(() => expect(away(".ax-agent-lanes__name")).toEqual([false, false, false]));
  unmount();
  render(<MissionControl {...props} agents={[...agents()].reverse()} />);
  expect(screen.queryByRole("treeitem", { name: /^Billing/ })).toBeNull();
  fireEvent.pointerEnter(dot());
  expect(await screen.findByRole("treeitem", { name: /^Billing/ })).toBeTruthy();
});
