import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentsScreen } from "../../src/screens/agents";

vi.setConfig({ testTimeout: 30_000 });

it("opens, pauses and creates agents", () => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  const pause = vi.fn(), create = vi.fn();
  // Plain selectors: role queries work out every style of a whole screen and take seconds in jsdom
  const { container } = render(<AgentsScreen onPause={pause} onCreate={create} />);
  const card = (start: string) => container.querySelector<HTMLElement>(`ul[aria-label="Agents"] button[aria-label^="${start}"]`)!;
  fireEvent.click(card("Scout"));
  expect(card("Scout").getAttribute("aria-current")).toBe("true");
  expect(container.querySelector(".ax-shell-detail h2")?.textContent).toBe("Scout");
  fireEvent.click(screen.getByText("Pause"));
  expect(pause).toHaveBeenCalledWith(expect.objectContaining({ id: "scout" }), true);
  expect(card("Scout").getAttribute("aria-label")).toContain("Paused");
  fireEvent.click(container.querySelector('button[aria-label="New agent"]')!);
  const name = screen.getByLabelText("Name");
  fireEvent.change(name, { target: { value: "Scout" } });
  fireEvent.keyDown(name, { key: "Enter", metaKey: true });
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ id: "scout-2", name: "Scout", status: "idle" }));
  expect(container.querySelectorAll('ul[aria-label="Agents"] button')).toHaveLength(5);
});
