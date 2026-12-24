import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { ComputerUse, type UseStep } from "../../src/components/computer-use";

const steps: UseStep[] = [{ id: "open", label: "Open the setup", detail: "app.lumen.ai/setup", kind: "open" }, { id: "name", label: "Type the company name", detail: "Lumen Labs", kind: "type" }, { id: "plan", label: "Pick the plan", detail: "Team", kind: "select" }, { id: "next", label: "Continue", kind: "click" }];
const spots = [[50, 20], [42, 38], [42, 60], [62, 84], [62, 84]];
const box = { border: "1px solid var(--aui-border-strong, #0002)", borderRadius: 6, height: "13%", padding: "0 10px", display: "flex", alignItems: "center", fontSize: 12 } as const;
function Run(props: any) {
  const [at, setAt] = useState(0), [you, setYou] = useState(false);
  useEffect(() => { if (you) return; const t = setInterval(() => setAt((i) => (i > steps.length ? 0 : i + 1)), 2400); return () => clearInterval(t); }, [you]);
  const [x, y] = spots[Math.min(at, 4)];
  return (
    <ComputerUse {...props} steps={steps} current={Math.min(at, 4)} cursor={{ x, y, click: at }} control={you ? "you" : "agent"} onTakeOver={() => { setYou(true); props.onTakeOver?.(); }} onHandBack={() => { setYou(false); props.onHandBack?.(); }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: "4%", padding: "0 24%", boxSizing: "border-box" }}>
        <b style={{ fontSize: 14 }}>Set up your workspace</b>
        <span style={{ fontSize: 11 }}>Company</span><div style={box}>{at > 1 ? "Lumen Labs" : ""}</div>
        <span style={{ fontSize: 11 }}>Plan</span><div style={box}>{at > 2 ? "Team" : "Choose…"}</div>
        <div style={{ ...box, alignSelf: "flex-end", background: "#5b5bd6", color: "white" }}>Continue</div>
      </div>
    </ComputerUse>
  );
}
export default { component: ComputerUse, props: { agent: { id: "browser", name: "Browser agent" }, model: { name: "Large model" }, url: "app.lumen.ai/setup" }, render: (p) => <Run {...p} /> } satisfies Demo;
