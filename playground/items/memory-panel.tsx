import { MemoryPanel } from "../../src/components/memory-panel";
import type { Demo } from "../demos";

export default { component: MemoryPanel, skip: ["onChange"], props: { action: { label: "Manage", onClick: () => {} }, memories: [
  { id: "ts", text: "Prefers TypeScript examples over plain JavaScript", category: "Preferences", source: "From chat", date: "Oct 12" },
  { id: "short", text: "Likes short answers, details on request", category: "Preferences", source: "You added", date: "Oct 02" },
  { id: "role", text: "Product designer and front-end developer", category: "Work", source: "From chat", date: "Sep 28" },
  { id: "tz", text: "Works from Lisbon, mornings are for deep work", category: "Work", source: "From calendar", date: "Sep 14", paused: true },
  { id: "fintech", text: "Redesigning a fintech onboarding flow, due Oct 24", category: "Projects", source: "From chat", date: "Oct 11" } ] } } satisfies Demo;
