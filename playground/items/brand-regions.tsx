import type { Demo } from "../demos";
import { BrandRegionsScreen } from "../../src/screens/brand-regions";

export default { component: BrandRegionsScreen, fill: true, props: { brand: "Northwind", answers: 5600, date: new Date("2026-12-20T00:00:00Z"), defaultTab: "Regions", workspace: "Acme", loading: false, empty: false } } satisfies Demo;
