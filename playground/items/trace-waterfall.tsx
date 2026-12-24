import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { TraceWaterfall, type TraceSpan, type TraceWaterfallProps } from "../../src/components/trace-waterfall";

const root: TraceSpan = {
  id: "run", name: "Orchestrator", kind: "agent", status: "done", start: 0, end: 31000, input: "Launch the new pricing page",
  children: [
    { id: "plan", name: "Plan the launch", kind: "llm", model: "Opus 5.5", detail: "Opus 5.5", status: "done", start: 600, end: 5200, tokensIn: 3240, tokensOut: 880, cost: 0.115, input: "Launch the new pricing page by Friday.", output: "Research the market, write the copy, build the page, then check it." },
    { id: "research", name: "Researcher", kind: "subagent", status: "done", start: 5400, end: 14800, children: [
      { id: "search", name: "web_search", kind: "tool", detail: "SaaS pricing pages", status: "done", start: 5700, end: 7100 },
      { id: "read", name: "read_page", kind: "tool", detail: "pricing.example", status: "failed", start: 7200, end: 8900, error: "The page took too long to answer." },
      { id: "notes", name: "Summarize", kind: "llm", model: "Haiku 5", detail: "Haiku 5", status: "done", start: 9100, end: 14600, tokensIn: 18200, tokensOut: 1100, cost: 0.024 },
    ] },
    { id: "write", name: "Writer", kind: "subagent", status: "done", start: 14900, end: 23800, children: [{ id: "draft", name: "Draft the copy", kind: "llm", model: "Sonnet 5.5", detail: "Sonnet 5.5", status: "done", start: 15100, end: 23600, tokensIn: 6100, tokensOut: 2400, cost: 0.054 }] },
    { id: "deploy", name: "deploy_preview", kind: "tool", detail: "pricing-v2", status: "done", start: 24000, end: 27900 },
    { id: "check", name: "Check the page", kind: "llm", model: "Opus 5.5", detail: "Opus 5.5", status: "done", start: 28100, end: 30800, tokensIn: 4400, tokensOut: 310, cost: 0.047 },
  ],
};
const at = (span: TraceSpan, now: number): TraceSpan => {
  const busy = (span.end ?? 0) > now;
  return { ...span, status: busy ? "running" : span.status, end: busy ? undefined : span.end, error: busy ? undefined : span.error, output: busy ? undefined : span.output, children: span.children?.filter((c) => c.start <= now).map((c) => at(c, now)) };
};
/** Plays the run at three times the speed */
function Run(props: TraceWaterfallProps) {
  const [now, setNow] = useState(8000), end = props.root.end ?? 0, over = now >= end;
  useEffect(() => { if (over) return; const timer = setInterval(() => setNow((n) => n + 240), 80); return () => clearInterval(timer); }, [over]);
  return <TraceWaterfall {...props} root={at(props.root, now)} now={now} />;
}
export default { component: TraceWaterfall, props: { root }, render: (p) => <Run {...p} /> } satisfies Demo;
