import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { InvoiceCredit } from "../../src/blocks/invoice-credit";

it("credits picked lines within their total and reports the sum with tax", () => {
  const onIssue = vi.fn();
  render(<InvoiceCredit lines={[{ id: "a", name: "Plan", qty: 2, rate: 50, tax: 0.2 }, { id: "b", name: "Odd", qty: 1, rate: NaN, tax: 0.2 }]} onIssue={onIssue} />);
  expect(screen.getByText("NaN")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Credit this invoice" }));
  expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Credit note/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Plan" }));
  const field = screen.getByRole("textbox", { name: /Amount to credit for Plan/ }) as HTMLInputElement;
  fireEvent.change(field, { target: { value: "30" } });
  fireEvent.keyDown(field, { key: "Escape" });
  expect(field.value).toBe("100.00");
  fireEvent.change(field, { target: { value: "999" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(field.value).toBe("100.00");
  fireEvent.change(field, { target: { value: "25.5" } });
  fireEvent.keyDown(field, { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Issue credit note" }));
  expect(onIssue).toHaveBeenCalledWith({ a: 25.5 }, 30.6);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit" }));
});
