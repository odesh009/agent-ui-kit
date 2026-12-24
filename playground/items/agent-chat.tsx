import type { Demo } from "../demos";
import { AgentChatScreen } from "../../src/screens/agent-chat";

export default { component: AgentChatScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
