import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentToolCallsScreen } from "../../src/screens/agent-tool-calls";

vi.setConfig({ testTimeout: 30_000 });
const button = (root: HTMLElement, text: string) => [...root.querySelectorAll("button")].find((b) => b.textContent === text)!;

it("approves a waiting call from its panel", () => {
  const onResolve = vi.fn(), onSelect = vi.fn();
  const { container } = render(<AgentToolCallsScreen live={false} onResolve={onResolve} onSelect={onSelect} />);
  fireEvent.click([...container.querySelectorAll("button")].find((b) => b.textContent?.includes("needs approval"))!);
  expect(onSelect).toHaveBeenCalledWith({ kind: "call", id: "w1" });
  fireEvent.click(button(container, "Approve"));
  expect(onResolve).toHaveBeenCalledWith(expect.objectContaining({ id: "w1", tool: "billing" }), "approve");
  expect(button(container, "Approve")).toBeUndefined();
});

it("disconnects a tool on the second click and keeps its calls", () => {
  const onDisconnect = vi.fn();
  const { container } = render(<AgentToolCallsScreen live={false} onDisconnect={onDisconnect} />);
  fireEvent.click(container.querySelector('[data-node="tool:docs"]')!);
  fireEvent.click(button(container, "Disconnect"));
  expect(onDisconnect).not.toHaveBeenCalled();
  fireEvent.click(button(container, "Click again to disconnect"));
  expect(onDisconnect).toHaveBeenCalledWith(expect.objectContaining({ id: "docs" }));
  expect(container.querySelector('[data-node="tool:docs"]')).toBeNull();
  expect(container.querySelector('[aria-label="Calls"] ul')!.textContent).toContain("Docs");
});
