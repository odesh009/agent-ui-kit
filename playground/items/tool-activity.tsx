import type { Demo } from "../demos";
import { ToolActivity } from "../../src/components/tool-activity";

const tools = [{ id: "search", name: "Web search" }, { id: "code", name: "Code runner" }, { id: "db", name: "Database" }, { id: "files", name: "Files" }, { id: "mail", name: "Email" }, { id: "browser", name: "Browser" }];
const base = [38, 22, 14, 9, 4, 11];
const days = Array.from({ length: 16 }, (_, d) => ({ label: String(d + 3), counts: Object.fromEntries(tools.map((t, i) => { const wave = Math.sin(d * (0.7 + i * 0.23) + i * 2); return [t.id, wave < -0.45 ? 0 : Math.round(base[i] * (1 + wave))]; })) }));
export default { component: ToolActivity, props: { title: "Research agent activity", tools, days, onAction: () => {} } } satisfies Demo;
