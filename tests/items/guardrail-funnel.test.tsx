import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { GuardrailFunnel } from "../../src/components/guardrail-funnel";

it("walks the stages, goes back on Escape and never shows a redacted value", () => {
  const onStageChange = vi.fn(), onAction = vi.fn();
  const { container } = render(<GuardrailFunnel onStageChange={onStageChange} onAction={onAction} stages={[{ id: "a", label: "In", passed: 100 }, { id: "b", label: "PII", passed: 90, blocked: 10, examples: [{ id: "x", text: "Call 555-1234 or 555-1234", match: "555-1234", replace: "•••", action: "Allow once" }] }]} />);
  expect(container.innerHTML).not.toContain("555");
  const pii = screen.getByRole("option", { name: /PII.*90 through.*10 blocked, 10% of all/ });
  fireEvent.keyDown(pii, { key: "ArrowUp" });
  expect(screen.getByText("Nothing was stopped here")).toBeTruthy();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  fireEvent.click(screen.getByText("Allow once"));
  expect(onAction).toHaveBeenCalledWith("b", "x");
  expect(onStageChange).not.toHaveBeenCalled();
});
