import type { Demo } from "../demos";
import { AiChatConnectionScreen } from "../../src/screens/ai-chat-connection";

export default { component: AiChatConnectionScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
