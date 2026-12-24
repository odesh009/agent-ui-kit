import { useEffect, useState } from "react";
import { AgentLoop, type LoopArtifact, type LoopBack, type LoopStep } from "../../src/components/agent-loop";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const m = (name: string) => <Mark name={name} size={13} />;
const steps: LoopStep[] = [
  { id: "plan", label: "Plan", status: "done", model: "Claude Opus 5.5", logo: m("Claude"), summary: "Split the task into 4 changes", time: 66000, tokens: 15400, tools: [{ name: "Linear", logo: m("Linear") }] },
  { id: "build", label: "Build", status: "running", model: "GPT-5.1 Codex", logo: m("OpenAI"), summary: "Fixing the Pay button", time: 192000, tokens: 61000, progress: 0.4, tools: [{ name: "GitHub", logo: m("GitHub") }, { name: "Terminal" }, { name: "Vercel", logo: m("Vercel") }, { name: "npm" }] },
  { id: "qa", label: "QA", status: "failed", model: "Gemini 3 Pro", logo: m("Google"), summary: "2 of 48 checks failed", time: 48000, tokens: 9100 },
  { id: "review", label: "Review", status: "queued", model: "Claude Opus 5.5", logo: m("Claude") }, { id: "security", label: "Security", status: "queued" },
];
const loops: LoopBack[] = [{ from: "qa", to: "build", label: "checks failed", count: 2, reasons: ["Pay overlaps the footer at 375px", "Total off by one cent"] }, { from: "review", to: "plan", label: "scope changed", count: 1, reasons: ["Coupons must work with gift cards"] }, { from: "security", to: "build", label: "finding", count: 0 }, { from: "plan", to: "qa", count: 4 }];
const shot = <svg viewBox="0 0 118 72" width="100%" height="100%" preserveAspectRatio="xMidYMin slice"><rect width="118" height="72" fill="var(--x-subtle)" /><rect x="34" y="8" width="50" height="70" rx="5" fill="var(--x-surface)" stroke="var(--x-border2)" /><rect x="40" y="16" width="26" height="4" rx="2" fill="var(--x-faint)" /><rect x="40" y="26" width="38" height="16" rx="2" fill="var(--x-border)" /><rect x="40" y="52" width="38" height="8" rx="3" fill="var(--x-blue)" /></svg>;
const artifacts: LoopArtifact[] = [{ id: "s1", kind: "screenshot", step: "qa", title: "Checkout, 375px", status: "fail", preview: shot, logo: m("Chrome") }, { id: "s2", kind: "screenshot", step: "qa", title: "Checkout, 1280px", status: "pass", preview: shot, logo: m("Chrome") }, { id: "l1", kind: "log", step: "build", title: "Build log", status: "pass", lines: ["$ npm run build", "vite v8.1 building for production", "312 modules transformed", "✓ built in 3.8s"], meta: "3.8s" }];
function Live(p: any) {
  const [n, setN] = useState(2);
  useEffect(() => { const t = setTimeout(() => setN(3), 3000); return () => clearTimeout(t); }, []);
  return <AgentLoop {...p} loops={p.loops.map((l: LoopBack) => (l.from === "qa" ? { ...l, count: n } : l))} />;
}
export default { component: Live, props: { title: "Dev loop", subtitle: "shop, feat/coupons", logo: m("GitHub"), steps, loops, artifacts } } satisfies Demo;
