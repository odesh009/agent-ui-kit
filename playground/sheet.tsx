/* Many components on one page, for checking by eye:
   sheet.html?s=agent-board,agent-tree&w=640&dark=1  – s: slugs, w: column width, dark, h: height of components that fill, props: JSON for all of them, e.g. {"loading":true} */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { docs } from "./docs";
import { Preview, demos, loadDemo } from "./demos";
import "../src/theme.css";

const q = new URLSearchParams(location.search);
const w = +(q.get("w") ?? 440), h = +(q.get("h") ?? 420);
const slugs = q.get("s")?.split(",") ?? docs.map((d) => d.slug).slice(+(q.get("from") ?? 0), +(q.get("from") ?? 0) + +(q.get("n") ?? 12));
const dark = q.has("dark");
document.documentElement.classList.toggle("dark", dark);
document.body.style.cssText = `margin:0;font-family:system-ui;background:${dark ? "#111" : "#fafafa"};color:${dark ? "#eee" : "#111"}`;
function Live({ slug }: { slug: string }) {
  const [props, setProps] = useState<Record<string, any>>({ ...demos[slug]?.props, ...JSON.parse(q.get("props") ?? "{}") });
  const callbacks = (docs.find((d) => d.slug === slug)?.props ?? []).map((p) => p.name).filter((n) => /^on[A-Z]\w*$/.test(n));
  return <Preview slug={slug} props={props} callbacks={callbacks} onProps={(change) => setProps((p) => ({ ...p, ...change }))} />;
}
await Promise.all(slugs.map(loadDemo));
((globalThis as any).__agentUiSheetRoot ??= createRoot(document.getElementById("root")!)).render(
  <div style={{ columnWidth: w, columnGap: 16, padding: 12 }}>
    {slugs.map((slug) => (
      <div key={slug} data-slug={slug} style={{ breakInside: "avoid", marginBottom: 16, width: w, maxWidth: "100%", border: "1px dashed #8886", padding: 8, boxSizing: "border-box" }}>
        <small>{slug}</small>
        <div style={{ position: "relative", marginTop: 6, height: demos[slug]?.fill ? h : undefined }}>
          <Live slug={slug} />
        </div>
      </div>
    ))}
  </div>,
);
