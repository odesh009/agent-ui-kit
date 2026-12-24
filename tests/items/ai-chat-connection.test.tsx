import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AiChatConnectionScreen } from "../../src/screens/ai-chat-connection";

vi.setConfig({ testTimeout: 30_000 });

it("offers to save only once every check passes", async () => {
  vi.useFakeTimers();
  const apply = vi.fn(), save = vi.fn(), test = vi.fn();
  render(<AiChatConnectionScreen onApply={apply} onSave={save} onTest={test} />);
  const run = () => act(async () => { await vi.advanceTimersByTimeAsync(12_000); });
  await run();
  expect(screen.queryByText("Save connection")).toBeNull();
  fireEvent.click(screen.getByText("Use the new key"));
  await run();
  expect(apply).toHaveBeenLastCalledWith("key", expect.stringContaining("7c2e"));
  fireEvent.click(screen.getByText("Switch to gpt-5"));
  await run();
  expect(test).toHaveBeenCalledTimes(3);
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Save connection"));
  await run();
  expect(save).toHaveBeenCalledTimes(1);
  vi.useRealTimers();
});
