import { TaskBoard } from "../../src/blocks/task-board";
import type { Demo } from "../demos";

export default {
  component: TaskBoard,
  fill: true,
  props: {
    path: ["Northwind", "Launch", "Sprint 12"],
    statuses: [{ id: "todo", label: "To do" }, { id: "doing", label: "In progress" }, { id: "review", label: "In review" }, { id: "done", label: "Done" }],
    labels: [{ id: "bug", label: "Bug", color: "red" }, { id: "design", label: "Design", color: "purple" }, { id: "api", label: "API", color: "blue" }, { id: "docs", label: "Docs", color: "green" }, { id: "billing", label: "Billing", color: "orange" }],
    people: [{ id: "maya", name: "Maya Chen" }, { id: "jonas", name: "Jonas Weber" }, { id: "lena", name: "Lena Hart" }],
    tasks: [
      { key: "NW-41", title: "Show the yearly price first", detail: "The switch starts on monthly, so most visitors never see the discount.", status: "todo", priority: 3, estimate: 2, labels: ["design", "billing"], assignee: "maya", dueIn: 2, created: "Dec 19" },
      { key: "NW-44", title: "Retry failed webhooks with a growing delay between attempts", detail: "Three tries at most, then an alert.", status: "todo", priority: 2, estimate: 5, labels: ["api"], dueIn: 9, subtasks: { done: 0, total: 4 }, created: "Dec 20" },
      { key: "NW-46", title: "Write the migration guide", status: "todo", priority: 1, labels: ["docs"], assignee: "lena", created: "Dec 21" },
      { key: "NW-38", title: "Card expires during checkout", detail: "The form keeps the old card and fails without a message. Seen by 14 customers last week.", status: "doing", priority: 4, estimate: 3, labels: ["bug", "billing", "api", "design"], assignee: "jonas", dueIn: -1, subtasks: { done: 2, total: 3 }, pullRequest: 812, created: "Dec 16" },
      { key: "NW-40", title: "Seat picker for the Team plan", detail: "Steps of one up to 50, then of ten.", status: "doing", priority: 2, estimate: 3, labels: ["design"], assignee: "maya", dueIn: 0, created: "Dec 17" },
      { key: "NW-35", title: "Rate limits per workspace", detail: "Read them from the plan instead of the key.", status: "review", priority: 2, estimate: 8, labels: ["api"], assignee: "lena", pullRequest: 807, subtasks: { done: 5, total: 5 }, created: "Dec 11" },
      { key: "NW-30", title: "New invoice template", status: "done", priority: 1, estimate: 2, labels: ["billing"], assignee: "jonas", pullRequest: 798, created: "Dec 8" },
    ],
  },
} satisfies Demo;
