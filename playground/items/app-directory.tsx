import { AppDirectory } from "../../src/blocks/app-directory";
import { Icon } from "../../src/lib/core";
import type { Demo } from "../demos";
import { logo } from "./agent-ops-sidebar";

export default {
  component: AppDirectory,
  props: {
    subtitle: "Connect the tools your team already works in.",
    categories: [
      { id: "comms", label: "Communication", icon: <Icon name="mic" /> },
      { id: "dev", label: "Developer tools", icon: <Icon name="bolt" /> },
      { id: "finance", label: "Finance", icon: <Icon name="calendar" /> },
      { id: "docs", label: "Documents", icon: <Icon name="file" /> },
    ],
    apps: [
      { id: "slack", name: "Slack", vendor: "Slack Technologies", description: "Get answers and approvals in the channels your team already reads.", categories: ["comms"], logo: logo("slack"), color: "#8a3b8f", essential: true, connected: true },
      { id: "mail", name: "Mail", vendor: "Any provider", description: "Read, draft and send from a shared inbox.", categories: ["comms"], logo: logo("mail"), color: "#d5473a", essential: true },
      { id: "github", name: "GitHub", vendor: "GitHub", description: "Open pull requests, review changes and follow checks.", categories: ["dev"], logo: logo("github"), color: "#6b7280", connected: true },
      { id: "stripe", name: "Stripe", vendor: "Stripe", description: "Look up payments, send invoices and issue refunds within a limit you set.", categories: ["finance"], logo: logo("stripe"), color: "#635bff", essential: true },
      { id: "notion", name: "Notion", vendor: "Notion Labs", description: "Search pages and keep project notes up to date.", categories: ["docs"], logo: logo("notion"), color: "#6b7280" },
      { id: "sheets", name: "Sheets", vendor: "Google", description: "Read ranges and append rows.", categories: ["docs", "finance"], logo: logo("sheets"), color: "#1e8e4f" },
      { id: "harbor", name: "Harbor CRM", vendor: "Harbor", description: "Sync contacts, deals and notes in both directions.", categories: ["comms"] },
    ],
  },
} satisfies Demo;
