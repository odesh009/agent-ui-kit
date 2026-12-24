import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { IntegrationsScreen } from "../../src/screens/integrations";

vi.setConfig({ testTimeout: 30_000 });
const apps = [{ id: "a", name: "Alpha", description: "First", category: "Files" }, { id: "b", name: "Beta", description: "Second", category: "Sales" }];

it("connects when the promise settles and stays unconnected when it fails", async () => {
  const connect = vi.fn((app: { id: string }) => (app.id === "a" ? Promise.resolve() : Promise.reject(new Error("no"))));
  const { container } = render(<IntegrationsScreen apps={apps} onConnect={connect} />);
  await act(async () => { fireEvent.click(container.querySelector('button[aria-label="Connect Alpha"]')!); });
  expect(container.querySelector('ul[aria-label="Connected"]')!.textContent).toContain("Alpha");
  await act(async () => { fireEvent.click(container.querySelector('button[aria-label="Connect Beta"]')!); });
  expect(container.querySelector('button[aria-label="Connect Beta"]')).toBeTruthy();
  expect(screen.getAllByText("Beta didn't connect").length).toBeGreaterThan(0);
});

it("offers to request what the search doesn't find", () => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  const request = vi.fn();
  const { container } = render(<IntegrationsScreen apps={apps} onRequest={request} />);
  fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "Gamma" } });
  fireEvent.click(screen.getByText("Request integration"));
  fireEvent.click(screen.getByText("Send request"));
  expect(request).toHaveBeenCalledWith({ name: "Gamma", reason: "" });
});
