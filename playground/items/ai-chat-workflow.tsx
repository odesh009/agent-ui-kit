import type { Demo } from "../demos";
import { AiChatWorkflowScreen } from "../../src/screens/ai-chat-workflow";

export default { component: AiChatWorkflowScreen, fill: true, props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
