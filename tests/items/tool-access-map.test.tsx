import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ToolAccessMap, type MapAgent } from "../../src/components/tool-access-map";

const agents: MapAgent[] = [
  { id: "a", name: "Coder", status: "running", tools: [{ id: "g", calls: [{ id: "1", status: "done", input: { n: 1 }, output: "ok" }, { id: "2", status: "failed", input: { n: 2 }, error: "Boom" }] }, { id: "s" }] },
  { id: "b", name: "Writer", status: "done", tools: [{ id: "x", calls: [{ id: "3", status: "running", input: "hi" }] }] },
];
const tools = [{ id: "g", name: "GitHub" }, { id: "s", name: "Stripe" }, { id: "x", name: "Slack" }];

it("says how each tool stands for the agent on the map", () => {
  render(<ToolAccessMap agents={agents} tools={tools} />);
  expect(screen.getByRole("button", { name: "GitHub, Failed, 2 calls, 1 failed" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Stripe, Not used yet" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Slack, No access" })).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("tab", { name: "Coder" }), { key: "ArrowRight" });
  expect(screen.getByRole("button", { name: "Slack, Running, 1 call" })).toBeTruthy();
});
it("replays a call with a changed input, once it is valid", () => {
  const onReplay = vi.fn();
  render(<ToolAccessMap agents={agents} tools={tools} onReplay={onReplay} />);
  fireEvent.click(screen.getByRole("button", { name: /^GitHub/ }));
  expect(screen.getByText("Boom")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Edit input/ }));
  const input = screen.getByRole("textbox", { name: "Input" });
  fireEvent.change(input, { target: { value: "{ n: " } });
  fireEvent.keyDown(input, { key: "Enter", metaKey: true });
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.change(input, { target: { value: '{"n":5}' } });
  fireEvent.keyDown(input, { key: "Enter", metaKey: true });
  expect(onReplay.mock.calls[0].slice(0, 2)).toEqual([agents[0].tools[0].calls![1], { n: 5 }]);
});
