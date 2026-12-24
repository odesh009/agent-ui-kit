import { AgentGallery } from "../../src/blocks/agent-gallery";
import type { Demo } from "../demos";

export default {
  component: AgentGallery,
  props: { title: "Agents that run your playbook", subtitle: "Pick one to see how it works, step by step." },
} satisfies Demo;
