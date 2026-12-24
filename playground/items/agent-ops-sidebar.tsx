import { createElement } from "react";
import { FigmaIcon, GithubIcon, GoogleSheetIcon, Mail01Icon, Notion01Icon, SlackIcon, StripeIcon } from "@hugeicons/core-free-icons";
import { AgentOpsSidebar } from "../../src/blocks/agent-ops-sidebar";
import { Icon } from "../../src/lib/core";
import type { Demo } from "../demos";

const LOGOS = { slack: [SlackIcon, "#8a3b8f"], mail: [Mail01Icon, "#d5473a"], stripe: [StripeIcon, "#635bff"], notion: [Notion01Icon, "currentColor"], github: [GithubIcon, "currentColor"], sheets: [GoogleSheetIcon, "#1e8e4f"], figma: [FigmaIcon, "#e0603a"] } as const;
/** Sample app logos, also used by the other sidebar demos */
export const logo = (name: keyof typeof LOGOS) => (
  <svg viewBox="0 0 24 24" fill="none" stroke={LOGOS[name][1]} strokeWidth="2">{LOGOS[name][0].map(([tag, attrs]: any, i: number) => createElement(tag, { ...attrs, key: i, stroke: undefined, strokeWidth: undefined }))}</svg>
);
export const acme = <svg viewBox="0 0 24 24" width="22" height="22"><rect width="24" height="24" rx="6" fill="#2f5bea" /><path d="M6 17l6-11 6 11h-3.500L12 12l-2.500 5z" fill="#fff" /></svg>;
const tool = (id: keyof typeof LOGOS, name: string) => ({ id, name, icon: logo(id) });

export default {
  component: AgentOpsSidebar,
  fill: true,
  skip: ["onSelectAgent"],
  bind: { onSelect: "current" },
  props: {
    workspace: { name: "Northwind", logo: acme, onSwitch: () => {} },
    search: { label: "Find an agent", shortcut: "/", onOpen: () => {} },
    nav: [
      { id: "agents", label: "Agents", agent: true, meta: "8" },
      { id: "runs", label: "Runs", icon: <Icon name="list" /> },
      { id: "approvals", label: "Approvals", icon: <Icon name="check" />, badge: "2" },
    ],
    agents: [
      { id: "refunds", name: "Refund desk", on: true, busy: true, color: "blue", runs: 142, tools: [tool("mail", "Mail"), tool("stripe", "Stripe"), tool("slack", "Slack")] },
      { id: "triage", name: "Issue triage", on: true, color: "purple", runs: 57, tools: [tool("github", "GitHub"), tool("notion", "Notion"), tool("slack", "Slack"), tool("sheets", "Sheets"), tool("figma", "Figma")] },
      { id: "digest", name: "Weekly digest for the leadership team", on: false, color: "orange", runs: 0, tools: [tool("sheets", "Sheets"), { id: "crm", name: "Harbor CRM", color: "#14877f" }] },
    ],
    activity: { hours: [2, 1, 0, 0, 3, 5, 9, 14, 18, 22, 19, 25, 21, 16, 12, 17, 24, 20, 13, 9, 6, 8, 11, 7], retries: [9, 16], status: { label: "Healthy", tone: "ok" } },
    user: { name: "Maya Chen", detail: "Ops lead", onSettings: () => {} },
    current: "agents",
  },
} satisfies Demo;
