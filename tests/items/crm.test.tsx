import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CrmScreen } from "../../src/screens/crm";

vi.setConfig({ testTimeout: 30_000 });
const company = (id: string, name: string, stage: string) => ({ id, name, stage, category: "Retail", domain: "a.example", owner: "Ann", value: 1000, contact: "Bo" });

it("filters by stage and keeps the hidden companies when a row is deleted", () => {
  const change = vi.fn();
  const companies = [company("1", "Aster", "Lead"), company("2", "Birch", "Won"), company("3", "Cedar", "Won")];
  const { container } = render(<CrmScreen companies={companies} onCompaniesChange={change} />);
  fireEvent.click(container.querySelector('button[aria-label^="Won: 2 for $2,000"]')!);
  expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
  fireEvent.click(container.querySelector('input[aria-label="Select Birch"]')!);
  fireEvent.click(screen.getByText("Delete"));
  expect(change.mock.lastCall![0].map((c: { name: string }) => c.name)).toEqual(["Aster", "Cedar"]);
});

it("asks for a first company in the open view", () => {
  const add = vi.fn();
  const { container } = render(<CrmScreen empty onAdd={add} />);
  fireEvent.click([...container.querySelectorAll('[role="tab"]')].find((t) => t.textContent === "Contacts")!);
  expect(container.textContent).toContain("No contacts yet");
  fireEvent.click(screen.getByText("Add contact"));
  expect(add).toHaveBeenCalledWith("Contacts");
});
