import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FilesScreen } from "../../src/screens/files";

vi.setConfig({ testTimeout: 30_000 });

it("sorts, searches, opens a folder and starts a file from a template", () => {
  const go = vi.fn();
  const { container } = render(<FilesScreen onNavigate={go} folders={[{ id: "a", name: "Zebra", files: 9, hours: 1 }, { id: "b", name: "Apple", files: 2, hours: 5 }]} />);
  const names = () => [...container.querySelectorAll('ul[aria-label="Folders"] button[data-rove]')].map((b) => b.getAttribute("aria-label")!.split(",")[0]);
  expect(names()).toEqual(["Zebra", "Apple"]);
  fireEvent.click(container.querySelector('button[aria-label^="Sort by"]')!);
  fireEvent.click(screen.getByText("Name"));
  expect(names()).toEqual(["Apple", "Zebra"]);
  fireEvent.click(container.querySelector('ul[aria-label="Folders"] button[data-rove]')!);
  expect(go).toHaveBeenCalledWith("Apple");
  fireEvent.click(container.querySelector('ul[aria-label="File templates"] button')!);
  expect(container.querySelector('[role="tab"][title="project-brief.md"]')).toBeTruthy();
  fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "zeb" } });
  expect(names()).toEqual(["Zebra"]);
});
