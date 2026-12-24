import { ResearchSidebar } from "../../src/blocks/research-sidebar";
import { Icon } from "../../src/lib/core";
import type { Demo } from "../demos";
import { acme, logo } from "./agent-ops-sidebar";

export default {
  component: ResearchSidebar,
  fill: true,
  bind: { onSelect: "current", onDeepResearchChange: "deepResearch" },
  props: {
    brand: { name: "Fieldnote", logo: acme },
    primary: { label: "Start a brief", shortcut: "⌘N", busy: true, onClick: () => {} },
    nav: [
      { id: "sources", label: "Sources", icon: <Icon name="globe" />, meta: "126" },
      { id: "projects", label: "Projects", icon: <Icon name="folder" />, action: { label: "New project", onClick: () => {} } },
      { id: "alerts", label: "Alerts", icon: <Icon name="alert" />, badge: "2" },
    ],
    notebook: {
      label: "Open project", title: "Battery recycling", onMore: () => {},
      items: [
        { id: "notes", label: "Interview notes", icon: <Icon name="file" />, meta: "12" },
        { id: "market", label: "Market size", icon: <Icon name="file" />, meta: "4" },
        { id: "ask", label: "Ask this project", agent: true, shortcut: "⌘J" },
      ],
    },
    history: { onShowAll: () => {}, items: [
      { id: "h1", label: "Lithium prices since 2022", meta: "2h" },
      { id: "h2", label: "Who recycles cathode material in Europe today", meta: "1d" },
      { id: "h3", label: "EU battery passport rules", meta: "3d" },
    ] },
    model: { name: "Scout 2", onClick: () => {} },
    deepResearch: true,
    sources: { count: 126, apps: [logo("notion"), logo("sheets"), logo("slack"), logo("mail")], onClick: () => {} },
    user: { name: "Lena Hart", detail: "Insights", onClick: () => {} },
    current: "notes",
  },
} satisfies Demo;
