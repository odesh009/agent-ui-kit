import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { SupportSidebar } from "../../src/blocks/support-sidebar";

it("folds groups shut, says presence and counts the SLA safely", () => {
  render(<SupportSidebar workspace={{ name: "W" }} sla={{ label: "First reply", onTime: 5, atRisk: NaN, breached: -2 }}
    groups={[{ id: "team", label: "Team", items: [{ id: "m", label: "Maya", person: { presence: "away" } }, { id: "m", label: "Copy" }] }, { id: "team", label: "Twice", items: [] }]} />);
  expect(screen.queryByText("Copy")).toBeNull();
  expect(screen.queryByText("Twice")).toBeNull();
  expect(screen.getByRole("button", { name: /Maya.*away/ })).toBeTruthy();
  expect(screen.getByRole("img", { name: "First reply: 5 on time" })).toBeTruthy();
  const head = screen.getByRole("button", { name: "Team" });
  fireEvent.click(head);
  expect(head.getAttribute("aria-expanded")).toBe("false");
  expect(document.getElementById(head.getAttribute("aria-controls")!)!.hasAttribute("inert")).toBe(true);
});
