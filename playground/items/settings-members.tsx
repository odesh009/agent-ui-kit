import type { Demo } from "../demos";
import { SettingsMembersScreen } from "../../src/screens/settings-members";

export default { component: SettingsMembersScreen, fill: true, props: { me: "alex", defaultTab: "Members", loading: false, empty: false } } satisfies Demo;
