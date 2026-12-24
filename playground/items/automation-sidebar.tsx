import { AutomationSidebar } from "../../src/blocks/automation-sidebar";
import { Icon } from "../../src/lib/core";
import type { Demo } from "../demos";
import { acme, logo } from "./agent-ops-sidebar";

const ok = (n: number) => Array.from({ length: n }, () => "ok" as const);
export default {
  component: AutomationSidebar,
  fill: true,
  bind: { onSelect: "current" },
  props: {
    workspace: { name: "Northwind", logo: acme, plan: "Pro", onSwitch: () => {} },
    create: { label: "New workflow", onClick: () => {} },
    nav: [
      { id: "home", label: "Home", icon: <Icon name="home" /> },
      { id: "runs", label: "Runs", icon: <Icon name="bolt" />, live: true, badge: 2 },
      { id: "connections", label: "Connections", icon: <Icon name="link" />, meta: "14" },
    ],
    flows: {
      label: "Pinned", onAdd: () => {},
      items: [
        { id: "leads", label: "New lead to Slack", apps: [logo("mail"), logo("slack")], runs: [...ok(7), "running"] },
        { id: "invoice", label: "Paid invoice to ledger", apps: [logo("stripe"), logo("sheets")], runs: [...ok(4), "failed", "ok", "failed", "ok"] },
        { id: "sorter", label: "Sort support mail", agent: { id: "sorter", busy: true }, runs: [...ok(3), "skipped", ...ok(3), "running"] },
        { id: "release", label: "Release notes from merged pull requests", apps: [logo("github"), logo("notion")], runs: ok(8) },
        { id: "design", label: "Design handoff", apps: [logo("figma")], paused: true },
      ],
    },
    usage: { label: "Task runs", used: 9240, limit: 10000, detail: "Resets Jan 1", action: { label: "Upgrade", onClick: () => {} } },
    user: { name: "Jonas Weber", detail: "Admin", onSettings: () => {} },
    current: "home",
  },
} satisfies Demo;
