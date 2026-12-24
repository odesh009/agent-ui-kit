import type { Demo } from "../demos";
import { WorkflowBuilderScreen } from "../../src/screens/workflow-builder";

export default { component: WorkflowBuilderScreen, fill: true, props: { project: "Customer onboarding", loading: false, empty: false } } satisfies Demo;
