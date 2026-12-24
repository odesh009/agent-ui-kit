import { useState } from "react";
import type { Demo } from "../demos";
import { ScreenReveal } from "../../src/illustrations/screen-reveal";
import { Icon, type IconName } from "../../src/lib/core";

const menu: IconName[] = ["home", "list", "folder", "calendar", "settings"];
const card = { padding: 14, borderRadius: 10, border: "1px solid var(--x-border)", background: "var(--x-surface)" };

function Preview() {
  const [run, setRun] = useState(0);
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <ScreenReveal replayKey={run}>
        <div style={{ display: "flex", minWidth: 560, minHeight: 340 }}>
          <nav style={{ display: "grid", alignContent: "start", gap: 6, padding: 10, borderRight: "1px solid var(--x-border)" }}>
            <span data-reveal="rail" style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: 9, background: "var(--x-primary)", color: "var(--x-on-primary)" }}><Icon name="bolt" size={16} /></span>
            {menu.map((name) => <span key={name} data-reveal="rail" style={{ display: "grid", placeItems: "center", width: 32, height: 32, color: "var(--x-muted)" }}><Icon name={name} size={16} /></span>)}
          </nav>
          <main style={{ flex: 1, display: "grid", alignContent: "start", gap: 12, padding: 18, background: "var(--x-subtle)" }}>
            <h2 data-reveal="title" style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Usage</h2>
            <div data-reveal="rise" style={card}>
              <div style={{ color: "var(--x-muted)", fontSize: 12 }}>Tokens this week</div>
              <div style={{ display: "flex", alignItems: "end", gap: 8, height: 84, marginTop: 8 }}>{[38, 52, 44, 70, 61, 82, 74].map((h, i) => <span key={i} style={{ flex: 1, height: h, borderRadius: 4, background: "var(--x-blue)", opacity: i === 5 ? 1 : 0.35 }} />)}</div>
            </div>
            <div data-reveal="rise" style={card}>{[["Research", "1.2M"], ["Writer", "840k"]].map(([a, b]) => <div key={a} style={{ display: "flex", justifyContent: "space-between", lineHeight: "24px" }}><span>{a}</span><span className="ax-num">{b}</span></div>)}</div>
            <div data-reveal="after" style={{ display: "flex", gap: 14, color: "var(--x-muted)", fontSize: 12 }}><strong style={{ color: "var(--x-ink)" }}>Week</strong><span>Month</span><span>Year</span></div>
          </main>
        </div>
      </ScreenReveal>
      <button type="button" onClick={() => setRun((n) => n + 1)} style={{ justifySelf: "start" }}>Play again</button>
    </div>
  );
}

export default {
  component: ScreenReveal,
  props: {},
  render: () => <Preview />,
} satisfies Demo;
