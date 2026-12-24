import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryPanel } from "../../src/components/memory-panel";

const memories = [{ id: "a", text: "Likes tea", category: "Taste" }, { id: "b", text: "Lives in Rome", category: "Life" }, { id: "c", text: "Hates rain", category: "Taste" }];
afterEach(() => vi.useRealTimers());

it("forgets with undo at the old place, and Undo runs out", () => {
  vi.useFakeTimers();
  const onForget = vi.fn(), onRestore = vi.fn();
  render(<MemoryPanel memories={memories} onForget={onForget} onRestore={onRestore} />);
  fireEvent.click(screen.getByRole("button", { name: "Forget “Likes tea”" }));
  expect(onForget).toHaveBeenCalledWith("a");
  expect(screen.getByRole("status").textContent).toBe("Forgot “Likes tea”");
  fireEvent.click(screen.getByText("Undo"));
  expect(onRestore).toHaveBeenCalledWith(memories[0]);
  expect(screen.getAllByText(/tea|rain/).map((e) => e.textContent)).toEqual(["Likes tea", "Hates rain"]);
  fireEvent.click(screen.getByRole("button", { name: "Forget “Hates rain”" }));
  act(() => void vi.advanceTimersByTime(5100));
  expect(screen.queryByText("Undo")).toBeNull();
  expect(screen.queryByText("Hates rain")).toBeNull();
});
it("edits, adds into a category and reports the whole list when controlled", () => {
  const onChange = vi.fn(), onAdd = vi.fn();
  render(<MemoryPanel memories={memories} onChange={onChange} onAdd={onAdd} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit “Lives in Rome”" }));
  const field = screen.getByLabelText("Edit memory");
  fireEvent.change(field, { target: { value: "Lives in Oslo" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(onChange.mock.calls[0][0][1].text).toBe("Lives in Oslo");
  expect(screen.getByText("Lives in Rome")).toBeTruthy();
  fireEvent.click(screen.getByText("New memory"));
  fireEvent.click(screen.getByRole("radio", { name: "Life" }));
  fireEvent.change(screen.getByRole("textbox", { name: "New memory" }), { target: { value: "Has a dog" } });
  fireEvent.click(screen.getByText("Save"));
  expect(onAdd.mock.calls[0][0]).toMatchObject({ text: "Has a dog", category: "Life", source: "You added" });
});
