import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentRunDetailScreen } from "../../src/screens/agent-run-detail";

vi.setConfig({ testTimeout: 30_000 });

it("shows a finished run, moves with J and opens steps", () => {
  const { container } = render(<AgentRunDetailScreen />);
  expect(container.querySelector(".ax-agent-run-detail-top")?.textContent).toMatch(/1m 14s.*\$0\.173.*Steps12/);
  const rows = container.querySelectorAll<HTMLElement>(".ax-agent-run-detail-row > button");
  expect(container.textContent).toContain("Pick Attio.");
  act(() => rows[5].focus());
  fireEvent.keyDown(rows[5], { key: "j" });
  expect(document.activeElement).toBe(rows[6]);
  expect(rows[6].getAttribute("aria-label")).toBe("Fetch the price list, Tool call, Browser, 12s, failed");
  fireEvent.click(rows[6]);
  expect(container.textContent).toContain("The page asked for a sign-in");
});

it("follows a live run and stops it", () => {
  const stop = vi.fn();
  const { container, rerender } = render(<AgentRunDetailScreen elapsed={6} onStop={stop} />);
  const rows = () => container.querySelectorAll(".ax-agent-run-detail-row > button");
  expect(rows()).toHaveLength(2);
  expect(rows()[1].getAttribute("aria-label")).toContain("running");
  rerender(<AgentRunDetailScreen elapsed={10} onStop={stop} />);
  expect(rows()).toHaveLength(5);
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(stop).toHaveBeenCalledTimes(1);
  rerender(<AgentRunDetailScreen elapsed={40} onStop={stop} />);
  expect(rows()).toHaveLength(5);
  expect(screen.getByRole("button", { name: "Rerun" })).toBeTruthy();
});
