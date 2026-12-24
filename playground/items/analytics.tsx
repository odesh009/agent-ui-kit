import type { Demo } from "../demos";
import { AnalyticsScreen } from "../../src/screens/analytics";

export default { component: AnalyticsScreen, fill: true, props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
