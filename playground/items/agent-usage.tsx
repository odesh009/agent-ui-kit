import type { Demo } from "../demos";
import { AgentUsageScreen } from "../../src/screens/agent-usage";

export default { component: AgentUsageScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
