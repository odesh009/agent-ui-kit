import type { Demo } from "../demos";
import { InboxScreen } from "../../src/screens/inbox";

export default { component: InboxScreen, fill: true, props: { running: 3, defaultTab: "open", loading: false, empty: false } } satisfies Demo;
