import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentsRoadmapScreen } from "../../src/screens/agents-roadmap";

vi.setConfig({ testTimeout: 30_000 });

it("narrows the lanes to a state and clears again", () => {
  const { container } = render(<AgentsRoadmapScreen />);
  const lanes = () => [...container.querySelectorAll("[data-lane]")].map((l) => l.getAttribute("aria-label"));
  expect(lanes()).toHaveLength(8);
  fireEvent.click(container.querySelector('button[aria-label="Filter"]')!);
  const option = (name: string) => [...document.querySelectorAll<HTMLElement>('[role="checkbox"]')].find((o) => o.textContent === name)!;
  fireEvent.click(option("Needs you"));
  expect(lanes()).toHaveLength(1);
  expect(lanes()[0]).toContain("Needs you");
  fireEvent.click(option("Scout"));
  expect(lanes()).toHaveLength(0);
  fireEvent.click(screen.getByText("Clear filter"));
  expect(lanes()).toHaveLength(8);
});
