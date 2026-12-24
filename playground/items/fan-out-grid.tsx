import { FanoutGrid, type FanoutTask } from "../../src/components/fan-out-grid";
import type { Demo } from "../demos";

const names = ["northwind", "globex", "initech", "umbra", "hooli", "vandelay", "stark", "wayne", "acme", "tyrell"];
const tasks: FanoutTask[] = Array.from({ length: 160 }, (_, i) => {
  const base = { id: `t${i}`, label: `${names[i % 10]}-${i + 1}.com` }, start = Math.floor(i / 16) * 4200 + (i % 16) * 120;
  if (i < 104) return i % 23 === 11 ? { ...base, status: "failed", worker: `Worker ${(i % 16) + 1}`, start, end: start + 6100, attempts: 3, error: "Site blocks automated visits", cost: 0.002 } : { ...base, status: "done", worker: `Worker ${(i % 16) + 1}`, start, end: start + 3000 + (i % 7) * 400, cost: 0.004, result: `${40 + i} employees, Berlin, uses HubSpot` };
  if (i < 120) return { ...base, status: i % 9 === 4 ? "retrying" : "running", attempts: i % 9 === 4 ? 2 : 1, worker: `Worker ${(i % 16) + 1}`, start: 27_000, error: i % 9 === 4 ? "Timed out, trying again" : undefined };
  return { ...base, status: "queued" };
});
export default { component: FanoutGrid, props: { tasks, title: "Fan-out", job: "Enrich 160 leads", workers: 16, now: 29_400 } } satisfies Demo;
