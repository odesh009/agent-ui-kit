import type { Demo } from "../demos";
import { ToolCallLens, type ToolCall } from "../../src/components/tool-call-lens";

const day = Date.UTC(2026, 11, 11), hour = 36e5, tools = ["search_docs", "slack.post", "get_customer", "run_sql"];
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const calls: ToolCall[] = Array.from({ length: 1100 }, (_, i) => {
  const t = day + random() * 24 * hour, burst = t > day + 9.2 * hour && t < day + 12.4 * hour, slack = burst && random() < 0.6;
  const ms = slack ? 500 + random() * 2600 : 40 + 260 * random() ** 2.2 + (random() < 0.03 ? 400 : 0);
  return { t, ms, tool: slack ? "slack.post" : tools[i % 4], outcome: slack && random() < 0.45 ? "error" : random() < 0.008 ? "denied" : undefined };
});
export default {
  component: ToolCallLens,
  props: { title: "Tool calls", subtitle: "Support agent", agent: "support-agent", calls, slowAfter: 400, previousP95: 302, timeZone: "UTC", start: day, end: day + 24 * hour, intro: { from: day + 9 * hour, to: day + 12.6 * hour }, notes: [{ from: day + 9.2 * hour, to: day + 12.4 * hour, text: "The Slack API rate-limited us from 09:12, so most slack.post calls were retried." }] },
} satisfies Demo;
