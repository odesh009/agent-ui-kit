import type { Demo } from "../demos";
import { AgentInvestigationScreen } from "../../src/screens/agent-investigation";

export default { component: AgentInvestigationScreen, fill: true, props: { title: "Latency spike", loading: false, empty: false } } satisfies Demo;
