import type { Demo } from "../demos";
import { DataTable, TagColumnIcon, TextColumnIcon, type DataRow } from "../../src/components/data-table";
import { Icon } from "../../src/lib/core";

const rows: DataRow[] = [
  { id: "1", tool: "Figma", category: "Design", website: "https://figma.com", seats: 24, budget: 12345679 },
  { id: "2", tool: "Linear", category: "Planning", website: "https://linear.app", seats: 48, budget: 4608 },
  { id: "3", tool: "Notion", category: "Docs", website: "notion.so", seats: 52, budget: -4200 },
  { id: "4", tool: "Framer", category: "Design", website: "https://framer.com", seats: 6, budget: 1440 },
  { id: "5", tool: "Slack", category: "Chat", website: "https://slack.com", seats: 61, budget: 6344 },
  { id: "6", tool: "Loom", category: "Video", website: "https://loom.com", seats: null, budget: 0 },
];
export default {
  component: DataTable,
  props: {
    title: "Design Stack", icon: <Icon name="folder" />, rows,
    columns: [
      { key: "tool", label: "Tool", icon: <TextColumnIcon />, type: "title" }, { key: "category", label: "Category", icon: <TagColumnIcon />, type: "tag" },
      { key: "website", label: "Website", type: "link" }, { key: "seats", label: "Seats", type: "number" }, { key: "budget", label: "Budget", type: "number", width: 130 },
    ],
    tagTones: { Design: "violet", Planning: "blue", Docs: "amber", Chat: "green", Video: "pink" },
  },
} satisfies Demo;
