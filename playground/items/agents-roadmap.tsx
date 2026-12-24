import type { Demo } from "../demos";
import { AgentsRoadmapScreen } from "../../src/screens/agents-roadmap";

export default { component: AgentsRoadmapScreen, fill: true, props: { from: "2026-05-25", to: "2026-07-05", today: "2026-06-09", loading: false, empty: false } } satisfies Demo;
