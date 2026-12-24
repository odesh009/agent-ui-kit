import { useEffect, useState } from "react";
import { AgentPlan, type PlanStep } from "../../src/components/agent-plan";
import type { Demo } from "../demos";

const steps: PlanStep[] = [
  { id: "pull", title: "Pull Q3 revenue from the warehouse", detail: "Net of refunds, by plan", tool: "BigQuery" }, { id: "compare", title: "Compare with the forecast", detail: "Flag anything off by more than 5%" },
  { id: "memo", title: "Draft the board memo", tool: "Notion" }, { id: "chart", title: "Make three charts" }, { id: "send", title: "Send it to Lena for review", detail: "She gets a link, nothing goes to the board", tool: "Gmail" },
];
function Live(p: any) {
  const [list, setList] = useState<PlanStep[]>(p.steps), [status, setStatus] = useState(p.status ?? "draft"), [fail, setFail] = useState(true);
  useEffect(() => {
    if (status !== "running" || list.some((s) => s.status === "error")) return;
    const t = setTimeout(() => { const i = list.findIndex((s) => s.status === "active"); if (i < 0) return setList(list.map((s, k) => (k === 0 ? { ...s, status: "active" } : s))); if (list[i].id === "memo" && fail) { setFail(false); return setList(list.map((s, k) => (k === i ? { ...s, status: "error", error: "Notion refused the token" } : s))); } setList(list.map((s, k) => (k === i ? { ...s, status: "done" } : k === i + 1 ? { ...s, status: "active" } : s))); if (i === list.length - 1) setStatus("done"); }, 1400);
    return () => clearTimeout(t);
  }, [list, status, fail]);
  return <AgentPlan {...p} steps={list} status={status} onChange={(s) => { p.onChange?.(s); setList(s); }} onRun={(s) => { p.onRun?.(s); setList(s.map((x, k) => ({ ...x, status: k ? "pending" : "active" }))); setStatus("running"); }}
    onRetry={(id) => { p.onRetry?.(id); setList((l) => { const i = l.findIndex((s) => s.id === id); return l.map((s, k) => (k < i ? s : { ...s, status: k === i ? "active" : "pending", error: undefined })); }); }} />;
}
export default { component: Live, props: { title: "Prepare the Q3 board update", estimate: "~2 min", steps, onCancel: () => {} }, skip: ["status"], render: (p: any) => <div style={{ display: "grid", gap: 16 }}><Live {...p} /><Live {...p} status="running" /></div> } satisfies Demo;
