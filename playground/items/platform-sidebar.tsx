import { PlatformSidebar } from "../../src/blocks/platform-sidebar";
import { Icon } from "../../src/lib/core";
import type { Demo } from "../demos";
import { acme } from "./agent-ops-sidebar";

export default {
  component: PlatformSidebar,
  fill: true,
  bind: { onSelect: "current", onModeChange: "mode" },
  props: {
    workspace: { name: "Northwind", logo: acme, onSwitch: () => {} },
    modes: [{ id: "home", label: "Home" }, { id: "ask", label: "Ask", agent: true }],
    mode: "home",
    notifications: { unread: 3, onOpen: () => {} },
    nav: [
      { id: "models", label: "Models", icon: <Icon name="target" />, meta: "12" },
      { id: "knowledge", label: "Knowledge bases", icon: <Icon name="folder" />, meta: "5" },
      { id: "deployments", label: "Deployments", icon: <Icon name="upload" />, badge: "1" },
      { id: "agents", label: "Agents", agent: true, meta: "4" },
    ],
    spaces: {
      onAdd: () => {},
      items: [
        { id: "production", label: "Production", icon: <Icon name="globe" />, status: "live", meta: "v2.14" },
        { id: "staging", label: "Staging", status: "deploying" },
        { id: "preview", label: "Preview", icon: <Icon name="bolt" />, status: "failed", meta: "12m ago" },
        { id: "eu", label: "Production for the European region", status: "live", meta: "v2.13.8-hotfix" },
        { id: "sandbox", label: "Sandbox" },
      ],
    },
    usage: { label: "GPU hours", detail: "Dec", value: 0.72, onClick: () => {} },
    links: [{ id: "docs", label: "Documentation", icon: <Icon name="file" /> }],
    user: { name: "Lena Hart", detail: "ML platform", onMenu: () => {} },
    current: "production",
  },
} satisfies Demo;
