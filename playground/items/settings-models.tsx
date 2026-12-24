import type { Demo } from "../demos";
import { SettingsModelsScreen } from "../../src/screens/settings-models";

export default { component: SettingsModelsScreen, fill: true, props: { defaultChat: "auto", defaultImage: "gpt-image", keys: [{ provider: "OpenAI", masked: "sk-…4f2a", added: "Oct 12, 2026" }], workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
