import type { Demo } from "../demos";
import { CacheFlow } from "../../src/components/cache-flow";

export default {
  component: CacheFlow, bind: { onRangeChange: "range" },
  props: {
    title: "Semantic cache", subtitle: "Support assistant", agent: "support-assistant", previousHitRate: 0.606, range: "24h",
    sources: [{ id: "intercom", name: "Intercom", rate: 210, hitRate: 0.742 }, { id: "slack", name: "Slack", rate: 58, hitRate: 0.611 }, { id: "api", name: "API", rate: 169, hitRate: 0.468 }, { id: "mail", name: "Email", rate: 24, hitRate: 0.33 }],
    models: [{ id: "fast", name: "Fast model", share: 0.72, errorRate: 0.02 }, { id: "large", name: "Large model", share: 0.28, errorRate: 0.061 }],
  },
} satisfies Demo;
