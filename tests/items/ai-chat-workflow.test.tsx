import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AiChatWorkflowScreen } from "../../src/screens/ai-chat-workflow";

vi.setConfig({ testTimeout: 60_000 });
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const pass = async (ms: number) => { for (let i = 0; i < ms; i += 500) await act(async () => { await vi.advanceTimersByTimeAsync(500); }); };

it("builds, tests, asks before the live run, then publishes", async () => {
  const run = vi.fn(), resolve = vi.fn(), publish = vi.fn();
  const { container, getByText } = render(<AiChatWorkflowScreen onRun={run} onResolve={resolve} onPublish={publish} />);
  const step = (id: string) => container.querySelector<HTMLElement>(`[data-step="${id}"]`)!;
  await pass(20_000);
  expect(run.mock.calls).toEqual([["sample"]]);
  expect(step("maya").getAttribute("aria-label")).toBe("Send to Maya, skipped");
  step("split").focus();
  fireEvent.keyDown(step("split"), { key: "ArrowRight" });
  expect(document.activeElement).toBe(step("write"));
  fireEvent.keyDown(step("write"), { key: "ArrowDown" });
  expect(document.activeElement).toBe(step("ask"));
  fireEvent.click(getByText("Run live"));
  expect(resolve).toHaveBeenCalledWith("live-run", "Run live");
  await pass(12_000);
  expect(run).toHaveBeenLastCalledWith("live");
  expect(step("schedule").getAttribute("aria-label")).toContain("done, 4 items");
  fireEvent.click(getByText("Publish"));
  expect(publish).toHaveBeenCalledTimes(1);
});
