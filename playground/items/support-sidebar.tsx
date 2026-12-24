import { SupportSidebar } from "../../src/blocks/support-sidebar";
import { Icon } from "../../src/lib/core";
import type { Demo } from "../demos";
import { acme, logo } from "./agent-ops-sidebar";

export default {
  component: SupportSidebar,
  fill: true,
  bind: { onSelect: "current" },
  props: {
    workspace: { name: "Northwind", logo: acme },
    nav: [
      { id: "inbox", label: "Inbox", icon: <Icon name="list" />, badge: 8 },
      { id: "mentions", label: "Mentions", icon: <Icon name="user" />, dot: true },
      { id: "drafts", label: "Agent drafts", agent: { id: "drafts", busy: true }, meta: 5 },
    ],
    groups: [
      { id: "views", label: "Views", items: [
        { id: "all", label: "All conversations", icon: <Icon name="folder" />, children: [
          { id: "open", label: "Open", icon: <Icon name="target" />, meta: 42 },
          { id: "snoozed", label: "Snoozed", icon: <Icon name="calendar" />, meta: 7 },
          { id: "closed", label: "Closed", icon: <Icon name="check" /> },
        ] },
      ] },
      { id: "channels", label: "Channels", items: [
        { id: "email", label: "Email", tile: { icon: logo("mail") }, dot: true },
        { id: "slack", label: "Slack Connect", tile: { icon: logo("slack") } },
        { id: "widget", label: "Website widget", tile: { icon: <Icon name="globe" />, color: "#2f5bea" } },
      ] },
      { id: "team", label: "Team", items: [
        { id: "maya", label: "Maya Chen", person: { presence: "online" } },
        { id: "jonas", label: "Jonas Weber", person: { presence: "away" } },
        { id: "lena", label: "Lena Hart", person: { presence: "offline" } },
      ] },
    ],
    sla: { label: "First reply", value: "4m 12s", onTime: 182, atRisk: 11, breached: 4 },
    user: { name: "Priya Nair", detail: "Support", onSettings: () => {} },
    current: "inbox",
  },
} satisfies Demo;
