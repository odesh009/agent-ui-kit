import { useEffect, useState } from "react";
import { AgentQueue, type QueueJob, type QueueWorker } from "../../src/components/agent-queue";
import type { Demo } from "../demos";

const t0 = Date.now(), names = ["Summarize ticket #4821", "Embed 240 docs", "Draft reply, Acme", "Classify 60 emails", "Check the refund policy", "Translate the FAQ", "Review the contract", "Scrape competitor prices"], kinds: QueueJob["kind"][] = ["llm", "tool", "llm", "agent", "tool", "llm", "human", "agent"];
const workers: QueueWorker[] = [{ id: "w1", name: "Sonnet 5.5" }, { id: "w2", name: "GPT-6 Sol" }, { id: "w3", name: "Haiku 5.5" }];
const jobs: QueueJob[] = [
  ...Array.from({ length: 14 }, (_, i): QueueJob => ({ id: `h${i}`, name: names[i % 8], kind: kinds[i % 8], status: i === 9 ? "failed" : "done", enqueuedAt: t0 - 118_000 + i * 6000, startedAt: t0 - 108_000 + i * 6500, endedAt: t0 - 98_000 + i * 6800, error: i === 9 ? "The page asked for a login" : undefined })),
  { id: "r1", name: "Summarize ticket #4830", kind: "llm", status: "running", worker: "w1", enqueuedAt: t0 - 9000, startedAt: t0 - 4000, estimate: 9000 }, { id: "r2", name: "Embed 90 docs", kind: "tool", status: "running", worker: "w2", enqueuedAt: t0 - 8000, startedAt: t0 - 2000, progress: 0.35 },
  ...Array.from({ length: 6 }, (_, i): QueueJob => ({ id: `q${i}`, name: names[(i + 2) % 8], kind: kinds[(i + 2) % 8], status: "queued", enqueuedAt: t0 - 7000 + i * 900, priority: i === 4 ? "high" : "normal", attempt: i === 1 ? 2 : 1, maxAttempts: 3, detail: "From the support inbox" })),
];
function Live(p: any) {
  const [list, setList] = useState<QueueJob[]>(p.jobs), [paused, setPaused] = useState(false), [n, setN] = useState(3), [limits, setLimits] = useState<{ from: number; until: number }[]>([{ from: t0 - 60_000, until: t0 - 45_000 }]);
  useEffect(() => { let k = 0; const t = setInterval(() => { k++; const now = Date.now();
    if (k === 6) setLimits((l) => [...l, { from: now, until: now + 5000 }]);
    if (paused || (k > 5 && k < 11)) return;
    setList((l) => { let out = l.map((j): QueueJob => (j.status === "running" && now - j.startedAt! > (j.estimate ?? 7000) ? (j.name.includes("refund") && (j.attempt ?? 1) < 2 ? { ...j, status: "queued", attempt: 2, enqueuedAt: now, startedAt: undefined, worker: undefined } : { ...j, status: "done", endedAt: now }) : j.id === "r2" && j.status === "running" ? { ...j, progress: Math.min(1, j.progress! + 0.1) } : j));
      for (const w of workers.slice(0, n)) { const next = out.filter((j) => j.status === "queued").sort((a, b) => (a.priority === "high" ? 0 : 1) - (b.priority === "high" ? 0 : 1) || a.enqueuedAt - b.enqueuedAt)[0]; if (next && !out.some((j) => j.status === "running" && j.worker === w.id)) out = out.map((j) => (j.id === next.id ? { ...j, status: "running", worker: w.id, startedAt: now, estimate: 6000 } : j)); }
      return k % 3 ? out : [...out, { id: `n${k}`, name: names[k % 8], kind: kinds[k % 8], status: "queued", enqueuedAt: now }]; }); }, 1000); return () => clearInterval(t); }, [paused, n]);
  return <AgentQueue {...p} jobs={list} rateLimits={limits} workers={[...workers, { id: "w4", name: "Opus 5.5" }].slice(0, n)} maxConcurrency={4} paused={paused} onPausedChange={setPaused} onConcurrencyChange={setN} onPromote={(j) => setList((l) => l.map((o) => (o.id === j.id ? { ...o, priority: "high", enqueuedAt: 0 } : o)))} onCancel={(j) => setList((l) => l.filter((o) => o.id !== j.id))} />;
}
export default { component: Live, props: { jobs, workers, backpressure: 8, name: "support-agents" } } satisfies Demo;
