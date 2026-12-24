import { fireEvent, render, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FolderScreen } from "../../src/screens/folder";

vi.setConfig({ testTimeout: 30_000 });

it("takes uploads into an empty folder and gives a second one its own name", async () => {
  const upload = vi.fn(), go = vi.fn();
  const { container, getAllByText } = render(<FolderScreen empty onUpload={upload} onNavigate={go} />);
  fireEvent.click(getAllByText("Work in folder").at(-1)!);
  expect(go).toHaveBeenCalledWith("New chat");
  const file = new File(["hello"], "notes.zip");
  const input = container.querySelector('input[type="file"]')!;
  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() => expect(container.querySelectorAll("[data-file]")).toHaveLength(1));
  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() => expect([...container.querySelectorAll<HTMLElement>("[data-file]")].map((f) => f.dataset.file)).toEqual(["notes 2.zip", "notes.zip"]));
  expect(upload).toHaveBeenCalledWith([file], "Q3 Campaign");
});
