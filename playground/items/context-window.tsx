import type { Demo } from "../demos";
import { ContextWindow } from "../../src/components/context-window";

export default {
  component: ContextWindow,
  props: {
    limit: 200_000, model: "large-model-5", action: { label: "New chat", onClick: () => {} },
    parts: [
      { id: "system", label: "System prompt", tokens: 4200, locked: true },
      { id: "tools", label: "Tools", tokens: 12800 },
      { id: "files", label: "Files", items: [{ id: "schema", label: "schema.prisma", tokens: 9400 }, { id: "billing", label: "billing.ts", tokens: 21300 }, { id: "plans", label: "plans.json", tokens: 6100 }] },
      { id: "chat", label: "Conversation", tokens: 108600, compact: true },
    ],
  },
  skip: ["onRemoveItem", "onCompact"],
} satisfies Demo;
