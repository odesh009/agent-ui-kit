import type { Demo } from "../demos";
import { TrendChart } from "../../src/components/trend-chart";

const labels = Array.from({ length: 14 }, (_, i) => `Mar ${i + 3}`);
const now = [412, 455, 398, 470, 512, 388, 341, 460, 498, 530, 575, 610, 520, 588];
const last = [356, 380, 371, 390, 402, 330, 310, 395, 410, 422, 440, 431, 402, 445];
const small = { margin: "20px 0 4px", fontSize: 12, opacity: 0.6 };
export default {
  component: TrendChart,
  props: { variant: "area", label: "Spend per day", labels, format: (n: number) => `$${Math.round(n)}`, series: [{ label: "This period", values: now }, { label: "Last period", values: last, previous: true }] },
  render: (p) => (
    <div style={{ width: "100%" }}>
      <TrendChart {...p} />
      <div style={small}>Bars</div>
      <TrendChart {...p} variant="bar" />
      <div style={small}>Lines with a gap, zoomed in</div>
      <TrendChart label="Latency" zero={false} labels={labels} format={(n) => `${Math.round(n)}ms`} series={[{ label: "p50", values: now.map((v, i) => (i === 5 ? null : v)) }, { label: "p95", values: now.map((v) => v + 180) }, { label: "p99", values: last.map((v) => v + 390) }]} />
      <div style={small}>Sparkline, and no data</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <TrendChart variant="sparkline" label="Tokens" labels={labels} series={[{ label: "Tokens", values: now }]} />
        <TrendChart axis={false} height={40} label="Empty" labels={labels} series={[{ label: "Runs", values: labels.map(() => 0) }]} />
      </div>
    </div>
  ),
} satisfies Demo;
