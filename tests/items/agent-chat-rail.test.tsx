import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentChatRailScreen } from "../../src/screens/agent-chat-rail";

vi.setConfig({ testTimeout: 30_000 });

it("lists only the chats of the picked project", async () => {
  const navigate = vi.fn();
  const { container } = render(<AgentChatRailScreen onNavigate={navigate} />);
  const chats = () => container.querySelectorAll(".ax-agent-chat-rail-chats section button").length;
  expect(chats()).toBe(7);
  fireEvent.click(screen.getByLabelText("Project: All projects"));
  await act(async () => {});
  fireEvent.click(screen.getAllByText("Hiring").at(-1)!);
  expect(chats()).toBe(2);
  expect(navigate).toHaveBeenCalledWith("Hiring");
});
