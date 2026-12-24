import { useEffect, useState } from "react";
import { AgentMetroMap, type MetroLine, type MetroStation } from "../../src/components/agent-metro-map";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const m = (name: string) => <Mark name={name} size={13} />;
const stations: MetroStation[] = [
  { id: "brief", label: "Brief", col: 0, row: 1, duration: "1m 05s" }, { id: "split", label: "Split work", col: 1, row: 1, detail: "Three parts: the fix, its tests and the notes" },
  { id: "code", label: "Write fix", col: 2, row: 0, labelSide: "above", tools: [{ name: "GitHub", logo: m("GitHub") }] }, { id: "tests", label: "Tests", col: 3, row: 0, labelSide: "above", status: "failed", detail: "2 of 48 failed on Safari" },
  { id: "notes", label: "Draft notes", col: 2, row: 2, tools: [{ name: "Notion", logo: m("Notion") }] }, { id: "shots", label: "Screenshots", col: 3, row: 2 },
  { id: "review", label: "Review", col: 4, row: 1 }, { id: "prod", label: "Production", col: 5, row: 1, status: "waiting", detail: "Deploys to 100% of visitors" },
];
const lines: MetroLine[] = [
  { id: "planner", name: "Planner", model: "Claude Opus 5.5", logo: m("Claude"), stations: ["brief", "split", "review", "prod"], at: "split", status: "running" },
  { id: "coder", name: "Coder", model: "GPT-5.5 Codex", logo: m("OpenAI"), stations: ["split", "code", "tests", "review"], at: "tests", status: "running" },
  { id: "writer", name: "Writer", model: "Gemini 3 Pro", logo: m("Google"), stations: ["split", "notes", "shots", "review"], at: "notes", status: "running" },
  { id: "deploy", name: "Deployer", stations: ["review", "prod"], status: "idle" },
];
function Live(p: any) {
  const [at, setAt] = useState("notes");
  useEffect(() => { const t = setTimeout(() => setAt("shots"), 3000); return () => clearTimeout(t); }, []);
  return <AgentMetroMap {...p} lines={p.lines.map((l: MetroLine) => (l.id === "writer" ? { ...l, at } : l))} />;
}
export default { component: Live, props: { title: "Ship v2.4", stations, lines, onApprove: () => {}, onReject: () => {} } } satisfies Demo;
