import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AgentGallery } from "../../src/blocks/agent-gallery";

it("opens panels by click and arrow, and stops at the ends", () => {
  render(<AgentGallery defaultIndex={0} />);
  expect(screen.getByRole("group", { name: "Refund desk, 1 of 5" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show Bookkeeping" }));
  const open = screen.getByRole("group", { name: "Bookkeeping, 5 of 5" });
  fireEvent.keyDown(open, { key: "ArrowRight" });
  fireEvent.keyDown(open, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "Issue triage, 4 of 5" }));
});
