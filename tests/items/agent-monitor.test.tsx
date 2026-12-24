import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentMonitor } from "../../src/components/agent-monitor";

const steps = [{ id: "a", label: "Read the diff", state: "done" as const, took: 1700, detail: "All of it" }, { id: "b", label: "Build", state: "queued" as const }];
it("takes Enter and Escape for the ask, but not while a step's card is open", () => {
  const onAllow = vi.fn(), onDecline = vi.fn();
  render(<AgentMonitor state="waiting" agent={{ name: "Shipper" }} steps={steps} ask={{ title: "Ready to ship", command: "gh release" }} onAllow={onAllow} onDecline={onDecline} />);
  const card = screen.getByRole("region", { name: "Shipper, Needs you: Ready to ship" });
  fireEvent.keyDown(card, { key: "Enter" });
  expect(onAllow).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: /Read the diff/ }));
  expect(screen.getByText("All of it")).toBeTruthy();
  fireEvent.keyDown(card, { key: "Escape" });
  expect(onDecline).not.toHaveBeenCalled();
});
it("counts without the paused time and folds to a bar", () => {
  vi.useFakeTimers();
  render(<AgentMonitor state="finished" since={1000} until={31_000} pausedFor={11_000} steps={steps} />);
  expect(screen.getByRole("region", { name: "Agent, Finished: Finished in 19s" })).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Fold away"));
  act(() => void vi.runAllTimers());
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Agent, Finished: Finished in 19s. Open");
  vi.useRealTimers();
});
