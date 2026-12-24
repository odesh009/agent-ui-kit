import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentThreadScreen, type ThreadMessage } from "../../src/screens/agent-thread";

vi.setConfig({ testTimeout: 30_000 });
const messages: ThreadMessage[] = [
  { id: "a", role: "agent", at: 1, parts: [{ kind: "text", text: "Pick **one**" }, { kind: "decision", ask: { id: "q", question: "Which queue?" } }, { kind: "error", text: "Broke off" }] },
];
const decisions = [{ id: "q", question: "Which queue?", options: [{ id: "k", title: "Kafka" }, { id: "s", title: "SQS" }] }];

it("answers a decision in the thread and counts down", () => {
  const decide = vi.fn(), retry = vi.fn();
  const { container } = render(<AgentThreadScreen messages={messages} decisions={decisions} running={{ running: 2, needs: 1 }} onDecide={decide} onRetry={retry} />);
  expect(screen.getByText("1 need you")).toBeTruthy();
  fireEvent.click(container.querySelector('[role="option"]')!);
  expect(decide).toHaveBeenCalledWith("q", { option: "k" });
  expect(screen.queryByText("1 need you")).toBeNull();
  expect(container.querySelector('[data-answer="q"]')?.textContent).toContain("Kafka");
  expect(screen.getByText("· answered below")).toBeTruthy();
  fireEvent.click(screen.getByText("Retry"));
  expect(retry).toHaveBeenCalledWith("a");
});

it("keeps messages while offline and sends them once back", () => {
  const send = vi.fn();
  const { rerender } = render(<AgentThreadScreen messages={messages} onSend={send} connection="offline" />);
  const field = screen.getByLabelText("Message");
  fireEvent.change(field, { target: { value: "Later" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(send).not.toHaveBeenCalled();
  expect(screen.getByText("Waiting to send")).toBeTruthy();
  act(() => rerender(<AgentThreadScreen messages={messages} onSend={send} connection="online" />));
  expect(send).toHaveBeenCalledWith("Later", []);
});
