import { useState } from "react";
import { AgentOverview, type AgentOverviewProps } from "../../src/blocks/agent-overview";
import type { Demo } from "../demos";
import activity from "./tool-activity";
import timeSplit from "./agent-time-split";
import budget from "./token-budget";
import latency from "./latency-range";
import transit from "./run-transit";

const open = () => {};
function Overview({ window: slot, ...rest }: AgentOverviewProps) {
  const [[start, end], setSlot] = useState([540, 615]);
  return <AgentOverview {...rest} window={slot && { ...slot, start, end, onChange: (a, b) => setSlot([a, b]) }} />;
}
export default {
  component: AgentOverview,
  props: {
    title: "Research agent", subtitle: "This week",
    activity: { ...activity.props, title: "Tool calls", onAction: open },
    timeSplit: { ...timeSplit.props, title: "Time this week", onAction: open },
    budget: { ...budget.props, title: "Tokens per run", onAction: open },
    latency: { ...latency.props, title: "Response time", onAction: open },
    transit: { ...transit.props, title: "Customer migration", onAction: open },
    window: { title: "Next run", range: [510, 690], start: 540, end: 615, now: 565, step: 5, agent: { id: "indexer", name: "Indexer" }, label: "Reindex search", onAction: open },
  },
  render: (p) => <Overview {...p} />,
} satisfies Demo;
