import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentPermissionsScreen, type AgentPermissionsScreenRule } from "../../src/screens/agent-permissions";

vi.setConfig({ testTimeout: 30_000 });
const rules: AgentPermissionsScreenRule[] = [
  { id: "r", app: "a", action: "Read", level: "allow", kind: "read" }, { id: "w", app: "a", action: "Write", level: "allow", kind: "write", limit: { value: 50, unit: "$" } },
  { id: "x", app: "a", action: "Pay", level: "ask", kind: "risky" }, { id: "l", app: "a", action: "Wipe", level: "allow", kind: "risky", locked: true },
];

it("sets presets without touching red lines, and saves a limit on Enter only", () => {
  const change = vi.fn(), preset = vi.fn();
  const { container } = render(<AgentPermissionsScreen apps={[{ id: "a", name: "Alpha" }]} rules={rules} defaultApp="a" onChange={change} onPreset={preset} />);
  const radio = (i: number) => container.querySelectorAll<HTMLElement>('[role="radio"]')[i];
  const app = () => container.querySelector<HTMLElement>("button.ax-agent-permissions-app")!.getAttribute("aria-label");
  expect(radio(1).getAttribute("aria-checked")).toBe("true");
  expect(app()).toBe("Alpha: 2 on its own · asks before 2");
  const field = container.querySelector<HTMLInputElement>(".ax-agent-permissions-limit input")!;
  fireEvent.change(field, { target: { value: "80" } });
  fireEvent.keyDown(field, { key: "Escape" });
  expect(field.value).toBe("50");
  fireEvent.change(field, { target: { value: "120" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ id: "w", limit: { value: 120, unit: "$" } }));
  change.mockClear();
  fireEvent.click(radio(0));
  expect(change.mock.calls.map(([r]) => [r.id, r.level])).toEqual([["w", "ask"], ["x", "never"]]);
  expect(preset).toHaveBeenCalledWith("cautious");
  expect(app()).toBe("Alpha: 1 on its own · asks before 2 · never 1");
});
