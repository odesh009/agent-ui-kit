import type { Demo } from "../demos";
import { AgentHqScreen } from "../../src/screens/agent-hq";

export default { component: AgentHqScreen, fill: true, props: { live: true, loading: false, empty: false } } satisfies Demo;
