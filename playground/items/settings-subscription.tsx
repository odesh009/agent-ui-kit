import type { Demo } from "../demos";
import { SettingsSubscriptionScreen } from "../../src/screens/settings-subscription";

export default { component: SettingsSubscriptionScreen, fill: true, props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
