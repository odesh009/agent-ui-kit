import type { Demo } from "../demos";
import { MeteringChart } from "../../src/components/metering-chart";

const values = [1870, 2290, 2860, 2510, 1980, 1240, 1410, 2630, 2940, 3180, 3420, 2870, 1530, 1690, 3050, 3390, 3710, 3960, 3520, 2010, 2240];
const tools = [["Search", 0.38], ["Read file", 0.24], ["Run code", 0.16], ["Browser", 0.11], ["Mail", 0.07], ["Calendar", 0.04]] as const;
export default {
  component: MeteringChart,
  props: {
    title: "API calls", live: true, period: "Sep 1 – Sep 21",
    data: values.map((value, i) => ({ label: `Sep ${i + 1}`, value: i === 12 ? null : value, breakdown: tools.map(([label, part], k) => ({ label, value: value * part * (1 + ((i + k) % 3) * 0.2) })) })),
    totals: [{ label: "Total volume", value: 50390, format: (n: number) => `$${Math.round(n).toLocaleString("en-US")}` }, { label: "Total events", value: 36000 }],
    axisFormat: (n: number) => `${n / 1000}k`,
  },
} satisfies Demo;
