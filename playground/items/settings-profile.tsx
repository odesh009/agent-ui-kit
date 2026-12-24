import type { Demo } from "../demos";
import { SettingsProfileScreen } from "../../src/screens/settings-profile";

export default { component: SettingsProfileScreen, fill: true, props: { workspace: "Acme", loading: false } } satisfies Demo;
