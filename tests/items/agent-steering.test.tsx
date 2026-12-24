import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentSteering } from "../../src/components/agent-steering";

const steps = [{ id: "a", title: "Read", status: "active" as const }, { id: "b", title: "Write" }];

it("queues on Enter, interrupts on ⌘ Enter and clears on Escape", () => {
  const onQueue = vi.fn(), onInterrupt = vi.fn();
  render(<AgentSteering title="Run" steps={steps} queue={[{ id: "q", text: "Slow down" }]} onQueue={onQueue} onInterrupt={onInterrupt} />);
  const field = screen.getByRole("textbox", { name: "Steer the agent" }) as HTMLTextAreaElement;
  const type = (value: string) => fireEvent.change(field, { target: { value } });
  type("  Use batches "); fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
  expect(onQueue).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: "Enter" });
  expect(onQueue).toHaveBeenCalledWith("Use batches");
  expect(field.value).toBe("");
  type("Stop"); fireEvent.keyDown(field, { key: "Enter", metaKey: true });
  expect(onInterrupt).toHaveBeenCalledWith("Stop");
  type("x"); fireEvent.keyDown(field, { key: "Escape" });
  expect(field.value).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Apply “Slow down” now" }));
  expect(onInterrupt).toHaveBeenLastCalledWith("Slow down", "q");
});
it("announces a note the agent picked up", () => {
  const { rerender } = render(<AgentSteering title="Run" steps={steps} queue={[{ id: "q", text: "Slow down" }]} />);
  rerender(<AgentSteering title="Run" steps={[{ ...steps[0], notes: [{ id: "q", text: "Slow down", picked: "next" }] }, steps[1]]} queue={[]} />);
  expect(screen.getByRole("status").textContent).toBe("Picked up in Read: Slow down");
});
