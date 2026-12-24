import { LatencyRange } from "../../src/components/latency-range";
import type { Demo } from "../demos";

const p95 = [1900, 1750, 1600, 1580, 1720, 1900, 2300, 2900, 3400, 3100, 2600, 2400, 2350, 2700, 3200, 2800, 2300, 2100, 1950, 2050, 2450, 2600, 2200, 2050];
export default { component: LatencyRange, props: { title: "Support agent latency", target: 2500, points: p95.map((v, i) => ({ label: String((i + 15) % 24).padStart(2, "0"), p50: Math.round(v * (0.34 + (i % 4) * 0.04)), p95: v, runs: 220 + ((i * 137) % 400) })) } } satisfies Demo;
