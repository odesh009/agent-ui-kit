import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentSchedulesScreen } from "../../src/screens/agent-schedules";

vi.setConfig({ testTimeout: 30_000 });
const HOUR = 3_600_000;

it("pauses, skips and starts a run", () => {
  const calls = { onPause: vi.fn(), onSkip: vi.fn(), onRunNow: vi.fn() }, now = Date.now();
  const schedules = [{ id: "a", name: "Nightly", cadence: "Every night", runs: [now - 4 * HOUR, now + 2 * HOUR], duration: 60_000 }];
  const { container } = render(<AgentSchedulesScreen schedules={schedules} defaultSelected="a" {...calls} />);
  const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text)!;
  const status = () => container.querySelector('.ax-agent-schedules-around [role="status"]')!.textContent;
  expect(status()).toContain("Next: Nightly");
  fireEvent.click(button("Skip"));
  expect(calls.onSkip).toHaveBeenCalledWith("a", now + 2 * HOUR, true);
  expect(status()).toContain("Nothing runs");
  fireEvent.click(button("Run now"));
  expect(calls.onRunNow).toHaveBeenCalledWith("a");
  fireEvent.click(container.querySelector('[role="switch"]')!);
  expect(calls.onPause).toHaveBeenCalledWith("a", true);
  expect(schedules[0].runs.length).toBe(2);
});
