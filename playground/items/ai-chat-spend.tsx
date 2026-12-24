import type { Demo } from "../demos";
import { SpendChatScreen } from "../../src/screens/ai-chat-spend";

export default { component: SpendChatScreen, fill: true, skip: ["onAsk"], props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
