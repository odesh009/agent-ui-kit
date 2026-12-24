import type { Demo } from "../demos";
import { KpiChart } from "../../src/components/kpi-chart";

export default {
  component: KpiChart,
  props: {
    title: "Revenue", value: "$96.4k", delta: 7900, defaultIndex: 4, footer: "Top channels, last 7 days",
    format: (n: number) => `$${(n / 1000).toFixed(1)}k`,
    labels: ["Mar 3", "Mar 4", "Mar 5", "Mar 6", "Mar 7", "Mar 8", "Mar 9"],
    tooltipLabels: ["Tue, Mar 3", "Wed, Mar 4", "Thu, Mar 5", "Fri, Mar 6", "Sat, Mar 7", "Sun, Mar 8", "Mon, Mar 9"],
    series: [
      { label: "Organic", values: [4600, 4900, 5200, 5050, 5600, 5900, 6400] },
      { label: "Paid ads", values: [3100, 3400, 3200, 3900, 3700, 4100, 3950] },
      { label: "Referral", values: [1400, 1250, 1700, 1650, 2100, 1900, 2300] },
    ],
  },
} satisfies Demo;
