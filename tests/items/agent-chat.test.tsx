import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentChatScreen } from "../../src/screens/agent-chat";

vi.setConfig({ testTimeout: 30_000 });

it("puts budget and date from the chat into the brief", async () => {
  vi.useFakeTimers();
  render(<AgentChatScreen />);
  const draft = () => screen.getAllByText("Draft the campaign").at(-1)!.closest("button")!;
  expect(draft().disabled).toBe(true);
  const field = screen.getByLabelText("Message", { selector: ".ax-agent-thread-composer textarea" });
  fireEvent.change(field, { target: { value: "It may cost $12,000 and starts October 6" } });
  fireEvent.keyDown(field, { key: "Enter" });
  await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
  expect((screen.getByLabelText("Budget") as HTMLInputElement).value).toBe("$12,000");
  expect((screen.getByLabelText("Launch") as HTMLInputElement).value).toBe("October 6");
  expect(draft().disabled).toBe(false);
  vi.useRealTimers();
});
