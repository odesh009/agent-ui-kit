import type { Demo } from "../demos";
import { AgentToolCallsScreen } from "../../src/screens/agent-tool-calls";

export default { component: AgentToolCallsScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
