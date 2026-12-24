import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AccountsDatabaseScreen } from "../../src/screens/accounts-database";

vi.setConfig({ testTimeout: 30_000 });

it("sorts, opens a tab per account and survives messy data", () => {
  const onOpen = vi.fn();
  const accounts = [{ id: "x", name: "Alba", fit: 140, people: 10, hours: 3 }, { id: "x", name: "Brisa", fit: 20, people: 90, hours: 30, signal: "odd" }, { id: "z" }];
  const { container } = render(<AccountsDatabaseScreen accounts={accounts} onOpen={onOpen} />);
  const names = () => [...container.querySelectorAll("tbody b")].map((b) => b.textContent);
  expect(names()).toEqual(["Alba", "Brisa", "Unnamed company"]);
  expect(container.querySelector('[aria-label="Fit 100 of 100"]')).toBeTruthy();
  const head = container.querySelector<HTMLElement>('th[data-col="people"] button')!;
  fireEvent.click(head);
  expect(names()).toEqual(["Brisa", "Alba", "Unnamed company"]);
  expect(head.parentElement!.getAttribute("aria-sort")).toBe("descending");
  fireEvent.click(head);
  expect(names()).toEqual(["Alba", "Brisa", "Unnamed company"]);
  fireEvent.click(container.querySelectorAll<HTMLElement>("tbody button")[1]);
  fireEvent.click(container.querySelectorAll<HTMLElement>("tbody button")[0]);
  expect(container.querySelectorAll(".ax-shell-panel [role=tab]")).toHaveLength(2);
  fireEvent.click([...container.querySelectorAll("button")].find((b) => b.textContent === "Open account")!);
  expect(onOpen).toHaveBeenCalledWith(accounts[0]);
});
