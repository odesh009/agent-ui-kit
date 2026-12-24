"use client";

import { useState } from "react";
import { RevenueChat, type ChartFocus, type RevenueChatAnswer, type RevenueChatTurn } from "../blocks/revenue-chat";
import { AxButton, cx, Icon, Styles } from "../lib/core";
import { AppShell, appNav, type ShellChat, type ShellUser } from "../lib/shell";

/*
 * AI Chat / Revenue Analyst – the Revenue chat as a whole screen: chats in the sidebar, the conversation in the middle.
 * The charts, picking a part of one and asking about it live in the block.
 */

export type { ChartFocus };
export type RevenueChatScreenProps = {
  /** How the screen answers. `focus` is set when the question is about part of a chart. Without it the screen answers from its sample */
  onAsk?: (question: string, focus?: ChartFocus) => RevenueChatAnswer | Promise<RevenueChatAnswer>;
  /** The conversation so far */
  turns?: RevenueChatTurn[];
  /** The chats in the sidebar */
  chats?: ShellChat[];
  /** Id of the open chat */
  chatId?: string;
  /** A chat was opened – pass its turns. Left out, the sample chats open on their own */
  onOpenChat?: (chat: ShellChat) => void;
  /** New chat was pressed */
  onNewChat?: () => void;
  /** Gray lines, cards and chart in place of the conversation */
  loading?: boolean;
  /** A new chat: a short note and questions to start with */
  empty?: boolean;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Extra class on the root */
  className?: string;
};

const CHATS: ShellChat[] = [{ id: "quarter", title: "Revenue this quarter" }, { id: "refunds", title: "Refunds in August" }, { id: "churn", title: "Who left, and why" }];
const TURNS: Record<string, RevenueChatTurn[]> = {
  refunds: [
    { role: "user", text: "Why did refunds jump in August?" },
    { role: "assistant", text: "One batch of the canvas tote had a weak seam. It caused 61% of the refunds between August 9 and 23; without it, refunds were level.", kpis: [{ label: "Refunds in August", value: 9_840, change: 47.2 }, { label: "Without the tote", value: 3_840, change: -1.6 }], chart: { kind: "trend", labels: ["W28", "W29", "W30", "W31", "W32", "W33", "W34", "W35", "W36"], current: [1.1, 0.9, 1.2, 1, 2.4, 3.9, 2.5, 1.1, 0.9], previous: [1, 1, 1.1, 1, 1.1, 0.9, 1, 1.1, 1], mark: 5 }, caption: "Weekly refunds against last year", sources: ["Stripe", "Shopify"], next: ["How is revenue doing this quarter?"] },
  ],
  churn: [
    { role: "user", text: "How much did we lose to customers who left?" },
    { role: "assistant", text: "Customers who left took $42K a month with them. Most were small teams on the monthly plan, and four in ten named the price.", chart: { kind: "split", title: "Lost revenue by plan", since: "on last quarter", previous: [21_000, 13_500, 6_000], groups: [{ name: "Monthly", parts: [{ name: "Price", value: 11_200 }, { name: "Other", value: 13_600 }] }, { name: "Yearly", parts: [{ name: "Price", value: 4_100 }, { name: "Other", value: 8_300 }] }, { name: "Custom", parts: [{ name: "Price", value: 1_000 }, { name: "Other", value: 3_800 }] }] }, caption: "Lost revenue by plan and reason", sources: ["HubSpot"], next: ["Which region grew most?"] },
  ],
};

export function RevenueChatScreen({ onAsk, turns, chats = CHATS, chatId, onOpenChat, onNewChat, loading, empty, workspace = "Acme", user = { name: "Alex Morgan" }, onNavigate, className }: RevenueChatScreenProps) {
  const [own, setOwn] = useState<string | null>(turns || empty || onAsk ? null : "quarter");
  const [fresh, setFresh] = useState(0);
  const open = empty ? null : chatId ?? own, chat = chats.find((c) => c.id === open);
  // Null is a new chat; a sample chat brings its turns, the first one the block's own
  const shown = turns ?? (open && !empty ? TURNS[open] : undefined);
  const start = () => { setOwn(null); setFresh((n) => n + 1); onNewChat?.(); };
  return (
    <AppShell active={open ?? "New chat"} nav={appNav} chats={chats} sideCards={false} defaultSidebarOpen={false} workspace={workspace} user={user}
      onNavigate={(label) => { if (label === "New chat") start(); onNavigate?.(label); }} onOpenChat={(next) => { setOwn(next.id); onOpenChat?.(next); }}
      header={{ title: chat?.title ?? (turns?.find((t) => t.role === "user")?.text || "New chat"), actions: <AxButton square aria-label="New chat" onClick={start}><Icon name="plus" size={15} /></AxButton> }} className={cx("ax-ai-chat-revenue", className)}>
      <Styles id="ai-chat-revenue" css={css} />
      <RevenueChat key={`${open}-${fresh}`} className="ax-ai-chat-revenue-chat" onAsk={onAsk} turns={shown} loading={loading} empty={empty || (!open && !turns)} />
    </AppShell>
  );
}

const css = /* css */ `
.ax-ai-chat-revenue-chat { flex: 1; }
`;
