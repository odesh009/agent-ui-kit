import type { Demo } from "../demos";
import { AgentChatRailScreen } from "../../src/screens/agent-chat-rail";

export default { component: AgentChatRailScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
