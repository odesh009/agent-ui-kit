import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { act } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { docs } from "../playground/docs";
import { Preview, demos, loadDemo } from "../playground/demos";

/* The server's markup must fit the browser's first render, also when that happens five seconds later */
const only = process.env.ITEMS?.split(",");
it.each(docs.map((d) => d.slug).filter((s) => !only || only.includes(s)))("%s hydrates", async (slug) => {
  await loadDemo(slug);
  const node = <Preview slug={slug} props={demos[slug]?.props ?? {}} callbacks={[]} />;
  const box = document.body.appendChild(document.createElement("div"));
  const win = globalThis.window;
  vi.stubGlobal("window", undefined);
  let html: string;
  try { html = renderToString(node); } finally { vi.unstubAllGlobals(); }
  expect(globalThis.window).toBe(win);
  box.innerHTML = html;
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now + 5000);
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const errors: string[] = [];
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => { root = hydrateRoot(box, node, { onRecoverableError: (e) => errors.push(String(e).slice(0, 700)) }); });
  act(() => root.unmount());
  box.remove(); clock.mockRestore(); quiet.mockRestore();
  expect(errors).toEqual([]);
});
