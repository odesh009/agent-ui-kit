import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MailInboxScreen } from "../../src/screens/mail-inbox";

vi.setConfig({ testTimeout: 30_000 });
const mail = (id: string, group: "needs" | "drafted" | "updates", draft?: string) => ({ id, from: `From ${id}`, subject: `Subject ${id}`, body: "Hello", group, minutes: 5, unread: true, draft });

it("opens mail with Enter, sends the draft and picks with Space", () => {
  const send = vi.fn(), list = [mail("a", "needs"), mail("b", "drafted", "My draft"), mail("c", "updates")];
  const { container } = render(<MailInboxScreen mail={list} onSend={send} />);
  const row = (id: string) => container.querySelector<HTMLElement>(`[data-mail="${id}"]`)!;
  row("a").focus();
  fireEvent.keyDown(row("a"), { key: "ArrowDown" });
  expect(document.activeElement).toBe(row("b"));
  fireEvent.keyDown(row("b"), { key: "Enter" });
  expect(row("b").hasAttribute("data-unread")).toBe(false);
  const reply = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Reply to From b"]')!;
  expect(reply.value).toBe("My draft");
  fireEvent.keyDown(reply, { key: "Enter", metaKey: true });
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }), "My draft");
  fireEvent.keyDown(row("c"), { key: " " });
  expect(row("c").getAttribute("aria-selected")).toBe("true");
  fireEvent.click(container.querySelector(".ax-shell-toolbar")!.querySelectorAll("button")[0]);
  expect(row("c")).toBeNull();
  expect(screen.getAllByText("Mail archived").length).toBeGreaterThan(0);
});
