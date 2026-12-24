import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CollaborationStream, type StreamMessage } from "../../src/components/collaboration-stream";

const agents = [{ id: "a", name: "Orchestrator" }, { id: "b", name: "Writer" }];
const messages: StreamMessage[] = [
  { id: "1", from: "you", to: "a", kind: "ask", text: "Launch it", at: "14:02" },
  { id: "2", from: "b", to: "you", kind: "question", text: "15% or 20%?", details: { items: ["Yearly only"] } },
  { id: "3", from: "b", to: "a", kind: "share", text: "Draft", replyTo: "1", attachments: [{ label: "page.md", preview: "Three plans" }] },
];
const field = () => screen.getByRole("combobox") as HTMLTextAreaElement;
const type = (value: string) => { fireEvent.change(field(), { target: { value, selectionStart: value.length } }); field().setSelectionRange(value.length, value.length); };

it("names an agent with @ and sends to them, or to the one answered", () => {
  const onSend = vi.fn();
  render(<CollaborationStream agents={agents} messages={messages} onSend={onSend} />);
  type("@wri");
  fireEvent.keyDown(field(), { key: "Enter" });
  expect(field().value).toBe("@Writer ");
  type("@Writer go");
  fireEvent.keyDown(field(), { key: "Enter" });
  expect(onSend).toHaveBeenLastCalledWith({ text: "@Writer go", to: ["b"] });
  fireEvent.click(screen.getAllByRole("button", { name: "Reply to Writer" })[0]);
  type("20%"); fireEvent.keyDown(field(), { key: "Enter" });
  expect(onSend).toHaveBeenLastCalledWith({ text: "20%", to: ["b"], replyTo: "2" });
  type("hi"); fireEvent.keyDown(field(), { key: "Enter" });
  expect(onSend).toHaveBeenLastCalledWith({ text: "hi", to: ["all"] });
});
it("is one Tab stop, opens details with Enter and drops the tag once answered", () => {
  const { rerender } = render(<CollaborationStream agents={agents} messages={messages} />);
  const all = () => screen.getAllByRole("group");
  expect(all().filter((m) => m.tabIndex === 0)).toHaveLength(1);
  all()[2].focus(); fireEvent.keyDown(all()[2], { key: "ArrowUp" });
  expect(document.activeElement).toBe(all()[1]);
  fireEvent.keyDown(all()[1], { key: "Enter" });
  expect(all()[1].getAttribute("aria-current")).toBe("true");
  expect(screen.getByText("Needs you")).toBeTruthy();
  rerender(<CollaborationStream agents={agents} messages={[...messages, { id: "4", from: "you", to: "b", kind: "reply", text: "20%", replyTo: "2" }]} />);
  expect(screen.queryByText("Needs you")).toBeNull();
});
