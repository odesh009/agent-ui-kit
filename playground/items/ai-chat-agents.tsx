import type { Demo } from "../demos";
import { AgentRunChatScreen } from "../../src/screens/ai-chat-agents";

export default { component: AgentRunChatScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
