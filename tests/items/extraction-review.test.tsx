import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ExtractionReview } from "../../src/components/extraction-review";

it("saves a wrong value as a failure case with its lesson", () => {
  vi.useFakeTimers();
  const onSaveCase = vi.fn();
  const doc = { id: "d", title: "Doc", text: "Order #1", fields: [{ id: "a", label: "a", value: "1", quote: "#1" }, { id: "t", label: "total", value: "9", from: { source: "Orders" } }] };
  render(<ExtractionReview docs={[doc]} model={{ id: "m", name: "M" }} onSaveCase={onSaveCase} />);
  for (let i = 0; i < 4; i++) act(() => { vi.advanceTimersByTime(700); });
  fireEvent.click(screen.getByRole("button", { name: "total: 9, looked up in Orders" }));
  fireEvent.click(screen.getByText("Mark as wrong"));
  fireEvent.change(screen.getByLabelText(/Right value/), { target: { value: "12" } });
  fireEvent.click(screen.getByLabelText("Out of date"));
  fireEvent.click(screen.getByText("Save case"));
  expect(onSaveCase).toHaveBeenCalledWith(expect.objectContaining({ field: "total", source: "Orders", wrong: "9", right: "12", reason: "Out of date", lesson: expect.stringContaining("Orders") }), doc);
  expect(screen.getByRole("button", { name: /total: 9.*marked wrong, 12 instead/ })).toBeTruthy();
  vi.useRealTimers();
});
