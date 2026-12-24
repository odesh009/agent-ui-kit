import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { docs } from "../playground/docs";
import { Preview, demos, loadDemo } from "../playground/demos";

/* Loading and empty, for everything that documents them */
const only = process.env.ITEMS?.split(",");
describe.each(["loading", "empty"])("%s", (state) => {
  it.each(docs.filter((d) => (!only || only.includes(d.slug)) && d.props.some((p) => p.name === state && p.type === "boolean")).map((d) => d.slug))("%s", async (slug) => {
    await loadDemo(slug);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const at = (on: boolean) => <Preview slug={slug} props={{ ...demos[slug]?.props, [state]: on }} callbacks={[]} />;
    const { rerender, container } = render(at(true));
    await act(async () => {});
    /* Mounted, since some only fill in with the clock or a playing chat; generated ids differ per mount */
    const look = (root: HTMLElement) => root.innerHTML.replace(/_r_\w+?_/g, "id");
    const other = look(container);
    rerender(at(false));
    await act(async () => {});
    expect(container.childElementCount).toBeGreaterThan(0);
    const normal = render(at(false));
    await waitFor(() => expect(look(normal.container), "looks the same as without it").not.toBe(other), { timeout: 4000 });
    const calls = error.mock.calls.map((c) => c.map(String).join(" ").slice(0, 300));
    error.mockRestore();
    expect(calls).toEqual([]);
  });
});
