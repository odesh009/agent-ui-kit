import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentGuardrailsScreen } from "../../src/screens/agent-guardrails";

vi.setConfig({ testTimeout: 30_000 });

it("tests a text, decides a catch, switches a rule", () => {
  const decide = vi.fn(), toggle = vi.fn();
  const { container } = render(<AgentGuardrailsScreen onDecide={decide} onToggle={toggle} />);
  const status = () => container.querySelector(".ax-agent-guardrails-verdict")!.textContent;
  const field = screen.getByLabelText("Text to test");
  fireEvent.change(field, { target: { value: "Refund $1,480 today" } });
  expect(status()).toContain("Caught");
  expect(status()).toContain("$1,480");
  fireEvent.change(field, { target: { value: "Refund $80 today" } });
  expect(status()).toBe("Passes");
  fireEvent.click(screen.getByText("Approve"));
  expect(decide).toHaveBeenCalledWith(expect.objectContaining({ id: "h0" }), true);
  expect(screen.queryByText("Approve")).toBeNull();
  const switches = container.querySelectorAll<HTMLInputElement>("ul[aria-label=Rules] input");
  switches[0].focus();
  fireEvent.keyDown(switches[0], { key: "ArrowDown" });
  expect(document.activeElement).toBe(switches[1]);
  fireEvent.click(switches[1]);
  expect(toggle).toHaveBeenCalledWith(expect.objectContaining({ id: "card" }), false);
});
