import { RevenueChat, type RevenueChatTurn } from "../../src/blocks/revenue-chat";
import type { Demo } from "../demos";

const turns: RevenueChatTurn[] = [
  { role: "user", text: "Which region grew most?" },
  { role: "assistant", text: "Europe grew most, by 23.6%, and new business there nearly doubled.", caption: "Revenue by region", sources: ["Stripe"],
    chart: { kind: "split", title: "Revenue by region", since: "on last quarter", previous: [512000, 284000, 171000, 88000], groups: [["N. America", 388000, 152000], ["Europe", 226000, 125000], ["Asia Pacific", 141000, 46000], ["L. America", 61000, 22000]].map(([name, a, b]) => ({ name: name as string, parts: [{ name: "Renewals", value: a as number }, { name: "New", value: b as number }] })) } },
  { role: "user", text: "How do these weeks compare with last year?", quote: { label: "W32 – W34", detail: "$282K · +19.5% on last year" } },
  { role: "assistant", text: "Revenue is up 14.2% on last year. Most of the gain came after the August price change.", caption: "Weekly revenue against last year", sources: ["Stripe", "HubSpot"], next: ["Which region grew most?", "Where will we end the year?"],
    kpis: [{ label: "Revenue", value: 1242000, change: 14.2 }, { label: "New customers", value: "318", change: 6.1 }, { label: "Refunds", value: 18400, change: -9.3 }],
    chart: { kind: "trend", labels: Array.from({ length: 14 }, (_, i) => `W${27 + i}`), current: [74, 78, 76, 81, 84, 90, 98, 94, 92, 91, 95, 97, 95, 97], previous: [70, 71, 73, 74, 72, 77, 79, 80, 78, 82, 81, 83, 84, 83], mark: 6 } },
];
// Without onAsk the block answers from its own sample
export default { component: RevenueChat, fill: true, skip: ["onAsk"], props: { turns } } satisfies Demo;
