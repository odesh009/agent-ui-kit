import type { Demo } from "../demos";
import { StatCard } from "../../src/components/stat-card";
import { TrendChart } from "../../src/components/trend-chart";
import { Icon } from "../../src/lib/core";
import { IconButton } from "../../src/components/icon-button";

const labels = ["Mar 3", "Mar 4", "Mar 5", "Mar 6", "Mar 7", "Mar 8", "Mar 9"];
const spark = (values: number[], label: string, color?: string) => <TrendChart variant="sparkline" label={label} labels={labels} series={[{ label, values, color }]} />;
export default {
  component: StatCard,
  skip: ["onClick"],
  props: { label: "Spend", value: 2741, format: (n: number) => `$${(n / 1000).toFixed(1)}k`, change: 16.5, changeLabel: "vs last week", lowerIsBetter: true, chart: spark([412, 455, 398, 470, 505, 441, 520], "Spend") },
  render: (p) => (
    <div style={{ display: "grid", gap: 12, width: "100%", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
      <StatCard {...p} />
      <StatCard label="Tokens" value={2_480_000_000} change={8.2} changeLabel="vs last week" icon={<Icon name="bolt" />} layout="inline" chart={spark([210, 240, 235, 260, 290, 310, 330], "Tokens", "teal")} footer="Resets on Apr 1" />
      <StatCard label="Median latency" value={842} format={(n) => `${Math.round(n)}ms`} change={-12.4} changeLabel="vs last week" lowerIsBetter href="#/stat-card" action={<IconButton size="sm" label="Latency options" icon={<Icon name="settings" />} />} />
      <StatCard label="Error rate" value="0.42%" change={0} changeLabel="vs last week" selected={false} />
      <StatCard label="Active agents" value={0} loading chart={<span />} />
    </div>
  ),
} satisfies Demo;
