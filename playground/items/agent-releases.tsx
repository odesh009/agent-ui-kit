import type { Demo } from "../demos";
import { AgentReleasesScreen } from "../../src/screens/agent-releases";

export default { component: AgentReleasesScreen, fill: true, props: { title: "Releases", defaultOpen: "r15", loading: false, empty: false } } satisfies Demo;
