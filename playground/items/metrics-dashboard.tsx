import { MetricsDashboard } from "../../src/blocks/metrics-dashboard";
import type { Demo } from "../demos";

export default { component: MetricsDashboard, props: { title: "Sales", site: "Northwind Store", defaultRange: "30d", defaultMetric: "revenue", currency: "USD" } } satisfies Demo;
