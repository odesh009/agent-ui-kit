import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentRunChatScreen } from "../../src/screens/ai-chat-agents";

vi.setConfig({ testTimeout: 30_000 });

it("moves the chat and the card on, whichever is answered", async () => {
  vi.useFakeTimers();
  const resolve = vi.fn();
  const { container } = render(<AgentRunChatScreen onResolve={resolve} />);
  const run = () => act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
  await run();
  expect(screen.getAllByLabelText("Connect NetSuite")).toHaveLength(2);
  fireEvent.click(container.querySelector('.ax-ai-chat-agents-stuck button')!);
  expect(resolve).toHaveBeenCalledWith("numbers", "ledger", "connect");
  await run();
  expect(screen.queryByLabelText("Connect NetSuite")).toBeNull();
  fireEvent.click(container.querySelector('.ax-ai-chat-agents-block[data-tone="error"] button')!);
  expect(resolve).toHaveBeenLastCalledWith("charts", "export", "retry");
  await run();
  expect(screen.getByText("4 of 4")).toBeTruthy();
  vi.useRealTimers();
});
