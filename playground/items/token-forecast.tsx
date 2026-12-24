import { useState } from "react";
import type { Demo } from "../demos";
import { TokenForecast, type ForecastPoint } from "../../src/components/token-forecast";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const week = (offset: number) => { const d = new Date(Date.UTC(2026, 6, 6 + offset * 7)); return { label: `Week of ${months[d.getUTCMonth()]} ${d.getUTCDate()}`, tick: d.getUTCDate() <= 7 ? months[d.getUTCMonth()] : undefined }; };
const used = [2.5, 2.55, 2.4, 2.7, 2.62, 2.8, 3.1, 3.9, 4.4, 4.8, 5.5, 5.9, 6.3, 6.6, 7.1, 7.4];
const year = Array.from({ length: 26 }, (_, i) => 1 + i * 0.055 + Math.sin(i) * 0.08);
const ahead = (from: number, count: number): ForecastPoint[] => Array.from({ length: count }, (_, i) => { const f = 7.4e6 + (i + 1) * 0.42e6; return { ...week(from + i), forecast: f, low: f - (i + 1) * 0.13e6, high: f + (i + 1) * 0.17e6 }; });
const data: Record<string, { points: ForecastPoint[]; events: { at: number; label: string }[] }> = {
  "6m": { points: [...used.map((v, i) => ({ ...week(i), value: v * 1e6 })), ...ahead(16, 9)], events: [{ at: 6, label: "Claude added" }, { at: 10, label: "Research agent added" }] },
  "12m": { points: [...year.map((v, i) => ({ ...week(i - 26), value: v * 1e6 })), ...used.map((v, i) => ({ ...week(i), value: v * 1e6 })), ...ahead(16, 9)], events: [{ at: 32, label: "Claude added" }] },
};
function Live(props: any) {
  const [period, setPeriod] = useState("6m");
  return <TokenForecast {...props} {...data[period]} period={period} onPeriodChange={(p) => { setPeriod(p); props.onPeriodChange?.(p); }} />;
}
export default {
  component: TokenForecast,
  props: { title: "Agent Token Forecast 2026", periods: [{ id: "6m", label: "6 months" }, { id: "12m", label: "12 months" }] },
  render: (p) => <Live {...p} />,
} satisfies Demo;
