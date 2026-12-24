import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ThreatModel } from "../../src/components/threat-model";

it("reads flows, goes from a part to its flow and marks the risk fixed", () => {
  const onResolve = vi.fn();
  render(<ThreatModel name="Bot" onResolve={onResolve} nodes={[{ id: "a", name: "Agent", kind: "agent", col: 0, row: 0 }, { id: "m", name: "Model", kind: "service", col: 1, row: 0 }]} boundaries={[{ id: "c", label: "Cloud", nodes: ["a"] }]}
    flows={[{ id: "p", from: "a", to: "m", label: "Prompt", data: "pii", risk: { level: "high", title: "Unredacted", fix: "Redact" } }, { id: "x", from: "a", to: "gone", label: "Lost" }]} />);
  fireEvent.click(screen.getByRole("button", { name: "Agent, agent, 1 flow, 1 open risk" }));
  fireEvent.click(screen.getByRole("button", { hidden: true, name: /^Prompt.*Model$/ }));
  expect(screen.getByRole("dialog", { hidden: true }).textContent).toContain("Leaves Cloud");
  fireEvent.click(screen.getByRole("button", { name: "Mark fixed", hidden: true }));
  expect(onResolve).toHaveBeenCalledWith("p");
  expect(screen.getByRole("dialog", { hidden: true }).contains(document.activeElement)).toBe(true);
  expect(screen.getByLabelText("Prompt, Agent to Model, personal data")).toBeTruthy();
});
