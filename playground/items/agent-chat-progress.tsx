import type { Demo } from "../demos";
import { AgentChatProgressScreen } from "../../src/screens/agent-chat-progress";

export default { component: AgentChatProgressScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
