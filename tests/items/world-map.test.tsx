import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { WorldMap } from "../../src/illustrations/world-map";

afterEach(cleanup);

test("picks a continent with the keyboard and names it", () => {
  const change = vi.fn();
  render(<WorldMap onContinentChange={change} />);
  const button = screen.getByRole("button", { name: "Continent: Europe" });
  fireEvent.keyDown(button, { key: "ArrowDown" });
  expect(button.getAttribute("aria-expanded")).toBe("true");
  const list = screen.getByRole("listbox");
  expect(document.activeElement).toBe(list);
  fireEvent.keyDown(list, { key: "ArrowDown" });
  fireEvent.keyDown(list, { key: "Enter" });
  expect(change).toHaveBeenCalledExactlyOnceWith("africa");
  expect(screen.getByRole("img").getAttribute("aria-label")).toBe("World map with Africa highlighted");
  expect(document.activeElement).toBe(button);
});

test("Escape closes without a change, and a controlled map stays", () => {
  const change = vi.fn();
  render(<WorldMap continent="asia" onContinentChange={change} />);
  const button = screen.getByRole("button");
  fireEvent.click(button);
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  expect(button.getAttribute("aria-expanded")).toBe("false");
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(button);
  fireEvent.click(screen.getByRole("option", { name: "Oceania" }));
  expect(change).toHaveBeenCalledWith("oceania");
  expect(button.getAttribute("aria-label")).toBe("Continent: Asia");
});
