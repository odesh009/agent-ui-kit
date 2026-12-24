import type { Demo } from "../demos";
import { AutonomyDial, type AgentAction } from "../../src/components/autonomy-dial";
import { Icon } from "../../src/lib/core";

const actions: AgentAction[] = [
  { id: "read", label: "Read files and docs", detail: "Drive · Notion", risk: "safe", icon: <Icon name="file" /> },
  { id: "draft", label: "Draft emails", risk: "safe", icon: <Icon name="pencil" /> },
  { id: "send", label: "Send emails", detail: "To customers", risk: "risky", icon: <Icon name="up" /> },
  { id: "delete", label: "Delete files", risk: "destructive", icon: <Icon name="trash" /> },
  { id: "spend", label: "Spend money", detail: "Up to $500", risk: "destructive", icon: <Icon name="bolt" /> },
];
export default { component: AutonomyDial, props: { title: "Sales agent", actions, defaultPinned: ["spend"] } } satisfies Demo;
