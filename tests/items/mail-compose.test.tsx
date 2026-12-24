import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MailCompose, type MailSegment } from "../../src/components/mail-compose";

const lines: MailSegment[][] = [["Dear ", { variable: "name" }, ","], [], ["Bye"]];
const noah = { id: "noah", name: "Noah", email: "noah@x.io" };
afterEach(() => vi.useRealTimers());

it("writes letter by letter, then hands the text over for editing and sending", () => {
  vi.useFakeTimers();
  const onWritten = vi.fn(), onSend = vi.fn();
  render(<MailCompose lines={lines} subject="Hi" to={[noah]} writing speed={5} onWritten={onWritten} onSend={onSend} />);
  expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole("textbox", { name: "Message" }).getAttribute("aria-busy")).toBe("true");
  for (let i = 0; i < 40; i++) act(() => void vi.advanceTimersByTime(60));
  expect(onWritten).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Message" }), { key: "Enter", metaKey: true });
  expect(onSend).toHaveBeenCalledWith({ subject: "Hi", text: "Dear {name},\n\nBye", to: [noah], model: undefined, files: [] });
});
it("adds typed emails and discards everything", () => {
  const onRecipientsChange = vi.fn(), onSend = vi.fn();
  render(<MailCompose lines={lines} subject="Hi" to={[noah]} onRecipientsChange={onRecipientsChange} onSend={onSend} onDiscard={() => {}} />);
  fireEvent.click(screen.getByText("Add"));
  const field = screen.getByRole("combobox", { hidden: true });
  fireEvent.change(field, { target: { value: "a@b.io, noah@x.io c@d.io" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(onRecipientsChange.mock.calls[0][0].map((p: { id: string }) => p.id)).toEqual(["noah", "a@b.io", "c@d.io"]);
  fireEvent.click(screen.getByText("Discard"));
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(onSend.mock.calls[0][0]).toMatchObject({ subject: "", text: "" });
});
