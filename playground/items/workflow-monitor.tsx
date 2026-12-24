import { useEffect, useState, type CSSProperties } from "react";
import { WorkflowMonitor, type WorkflowMonitorProps } from "../../src/blocks/workflow-monitor";
import type { WorkflowPhase, WorkflowRun } from "../../src/components/workflow-run-timeline";
import type { Demo } from "../demos";

type Act = { page: number; do: "open" | "type" | "click"; label: string; detail?: string; x: number; y: number };
const pages = [{ name: "Workspace", url: "app.lumen.ai/setup", fields: ["Company", "Plan"] }, { name: "Team", url: "app.lumen.ai/team", fields: ["Email", "Role"] }, { name: "Billing", url: "app.lumen.ai/billing", fields: ["VAT number", "Country"] }, { name: "Finish", url: "app.lumen.ai/done", fields: ["Workspace name", "Region"] }];
const script: Act[] = pages.flatMap((p, page): Act[] => [
  { page, do: "open", label: `Open ${p.name}`, detail: p.url, x: 50, y: 14 }, { page, do: "type", label: `Fill in ${p.fields[0]}`, x: 40, y: 40 },
  { page, do: "click", label: `Pick ${p.fields[1]}`, x: 44, y: 63 }, { page, do: "click", label: "Continue", x: 31, y: 84 },
]);
const close = (runs: WorkflowRun[], at: number, all = false) => runs.map((r) => ({ ...r, phases: r.phases.map((p) => (p.end === undefined && (all || p.kind !== "agent") ? { ...p, end: at, status: "done" as const } : p)) }));
function perform(runs: WorkflowRun[], i: number, at: number): WorkflowRun[] {
  const act = script[i], page = pages[act.page];
  if (act.do === "open") return [...close(runs, at, true), { id: page.name, label: page.name, subject: page.url, phases: [{ id: "work", kind: "agent", title: "Agent at work", start: at, status: "running" }, { id: "open", kind: "trigger", title: act.label, start: at, end: at }] }];
  const phase: WorkflowPhase = act.do === "type" ? { id: `a${i}`, kind: "record", title: act.label, start: at } : { id: `a${i}`, kind: "action", title: act.label, start: at, end: at };
  return close(runs, at).map((r) => (r.id === page.name ? { ...r, phases: [...r.phases, phase] } : r));
}
const box: CSSProperties = { border: "1px solid var(--aui-border-strong, #0002)", borderRadius: 6, height: "13%", padding: "0 10px", display: "flex", alignItems: "center", fontSize: 12 };
function Monitor(props: WorkflowMonitorProps) {
  const [s, set] = useState(() => {
    // Starts mid-run, so there is a log to look at
    const start = Date.now() - 33_000;
    return { i: 9, you: false, start, runs: script.slice(0, 10).reduce<WorkflowRun[]>((runs, _, i) => perform(runs, i, start + i * 3400), []) };
  });
  useEffect(() => {
    if (s.you || s.i >= script.length) return;
    const timer = setTimeout(() => set((o) => (o.i + 1 < script.length ? { ...o, i: o.i + 1, runs: perform(o.runs, o.i + 1, Date.now()) } : { ...o, i: script.length, runs: close(o.runs, Date.now(), true) })), 3400);
    return () => clearTimeout(timer);
  }, [s.i, s.you]);
  const act = script[Math.min(s.i, script.length - 1)], page = pages[act.page];
  const hand = (you: boolean) => set((o) => { const at = Date.now(), runs = close(o.runs, at, true), last = runs.at(-1)!; return { ...o, you, runs: [...runs.slice(0, -1), { ...last, phases: [...last.phases, you ? { id: `y${at}`, kind: "approval", title: "You have the screen", start: at, status: "waiting" } : { id: `w${at}`, kind: "agent", title: "Agent at work", start: at, status: "running" }] }] }; });
  const on = script.slice(0, s.i).filter((a) => a.page === act.page).length;
  return (
    <WorkflowMonitor {...props} runs={s.runs} from={s.start} to={s.start + 60_000} agent={{ ...props.agent, url: page.url, steps: script.map((a, i) => ({ id: `${i}`, label: a.label, detail: a.detail, kind: a.do })), current: s.i, cursor: { x: act.x, y: act.y, click: s.i }, control: s.you ? "you" : "agent", onTakeOver: () => hand(true), onHandBack: () => hand(false),
      children: <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: "4%", padding: "0 24%", boxSizing: "border-box" }}><b style={{ fontSize: 14 }}>{page.name}</b>{page.fields.map((f, i) => [<span key={f} style={{ fontSize: 11 }}>{f}</span>, <div key={`${f}b`} style={box}>{on > i + 1 ? ["Lumen Labs", "Team"][i] : ""}</div>])}<div style={{ ...box, alignSelf: "flex-start", background: "#5b5bd6", color: "white" }}>Continue</div></div> }} />
  );
}
export default {
  component: WorkflowMonitor,
  props: { title: "New signup, workspace setup", agent: { agent: { id: "setup", name: "Setup agent" }, model: { name: "Opus 5.5" }, steps: [], current: 0 }, runs: [], from: 0, to: 60_000, labels: { trigger: "Open", action: "Click", record: "Type", agent: "Agent", approval: "You" } },
  skip: ["onShift"],
  render: (p) => <Monitor {...p} />,
} satisfies Demo;
