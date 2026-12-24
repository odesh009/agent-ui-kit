import type { Demo } from "../demos";
import { RevenueChatScreen } from "../../src/screens/ai-chat-revenue";

export default { component: RevenueChatScreen, fill: true, skip: ["onAsk", "onOpenChat"], props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
