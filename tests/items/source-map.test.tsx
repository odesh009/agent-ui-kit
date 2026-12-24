import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SourceMap, type SourceDoc } from "../../src/components/source-map";

const doc: SourceDoc = { id: "d", title: "Mail", text: "Pay $40 by May 2.", fields: [{ id: "a", label: "amount", type: "number", value: 40, quote: "$40" }, { id: "both", label: "terms", type: "string", value: "x", quote: "$40 by May 2" }, { id: "g", label: "po", type: "string", value: "made up", quote: "PO-1" }, { id: "c", label: "account", type: "string", value: "A-1", from: { source: "CRM" } }] };

it("marks only what the text holds, overlaps included, and lets you pick", () => {
  const onSelect = vi.fn();
  const { container } = render(<SourceMap docs={[doc]} autoPlay={false} onSelect={onSelect} />);
  expect([...container.querySelectorAll("mark")].map((m) => m.textContent)).toEqual(["$40", " by May 2"]);
  expect(screen.getByRole("button", { name: "po: not in input" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "account: A-1, looked up in CRM" })).toBeTruthy();
  const field = screen.getByRole("button", { name: "amount: 40, from the input" });
  fireEvent.click(field);
  expect(onSelect).toHaveBeenCalledWith(doc.fields[0], doc);
  expect(field.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("status").textContent).toBe("Mail: 2 of 4 fields found in the input");
});
