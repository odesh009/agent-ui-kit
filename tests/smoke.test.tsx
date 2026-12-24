import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { docs } from "../playground/docs";
import { Preview, demos, exportName, loadDemo } from "../playground/demos";

/* Every component with its demo. Only some of them: ITEMS=agent-board,agent-tree npx vitest run tests/smoke.test.tsx */
const only = process.env.ITEMS?.split(",");
const files = Object.keys(import.meta.glob("../src/{components,motion,blocks,illustrations,screens}/*.tsx")).map((f) => f.split("/").pop()!.replace(".tsx", ""));

it("has docs for every file, and no demo without one", () => {
  if (only) return expect(only.filter((slug) => !docs.some((d) => d.slug === slug))).toEqual([]);
  expect(docs.map((d) => d.slug).sort()).toEqual(files.sort());
  for (const slug of Object.keys(demos)) expect(files, slug).toContain(slug);
});

describe.each(docs.filter((d) => !only || only.includes(d.slug)).map((d) => [d.slug, d] as const))("%s", (slug, doc) => {
  const callbacks = doc.props.map((p) => p.name).filter((n) => /^on[A-Z]\w*$/.test(n));
  const node = async () => { await loadDemo(slug); return <Preview slug={slug} props={demos[slug]?.props ?? {}} callbacks={callbacks} />; };

  it("renders, updates and unmounts without errors", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const el = await node();
    const { container, rerender, unmount } = render(<StrictMode>{el}</StrictMode>);
    expect(container.childElementCount, exportName(slug)).toBeGreaterThan(0);
    await act(async () => {});
    rerender(<StrictMode>{el}</StrictMode>);
    unmount();
    const calls = error.mock.calls.map((c) => c.map(String).join(" ").slice(0, 400));
    error.mockRestore();
    expect(calls).toEqual([]);
  });
  it("renders on the server", async () => { expect(renderToString(await node()).length).toBeGreaterThan(0); });
});
