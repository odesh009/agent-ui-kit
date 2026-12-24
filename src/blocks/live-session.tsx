"use client";
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { cx, Styles, useControllable } from "../lib/core";
import { AgentSteering, type SteerStep } from "../components/agent-steering";
import { CollaborationStream, type StreamAgent, type StreamMessage } from "../components/collaboration-stream";
import { ContextWindow, type ContextPart } from "../components/context-window";

/** A step of the plan */
export type SessionStep = SteerStep & {
  /** Id of whoever works on it, "you" for a step that's yours */
  agent?: string;
};
export type LiveSessionProps = {
  /** "you" is there on its own */
  agents: StreamAgent[];
  /** In the order they were sent */
  messages: StreamMessage[];
  /** What the team works on: names the session and heads the plan */
  task?: string;
  /** The team's plan */
  steps: SessionStep[];
  /** How the plan stands */
  status?: "running" | "paused" | "done";
  /** The plan counts its running time from here */
  startedAt?: number | Date;
  /** The shared context; without it the plan stands alone */
  context?: { parts: ContextPart[]; limit: number; model?: string; modelIcon?: ReactNode };
  /** Agents are still at work: the stream follows new messages and says so */
  live?: boolean;
  /** Names that get their logo when a message mentions them */
  logos?: Record<string, ReactNode>;
  /** Id of the agent the session is narrowed to */
  focusAgent?: string | null;
  /** Called when an agent is picked or let go */
  onFocusAgentChange?: (id: string | null) => void;
  /** A message from you. `to` holds the agents named with @, or the one answered, else ["all"] */
  onSend?: (message: { text: string; to: string[]; replyTo?: string }) => void;
  /** The plan's pause button */
  onPause?: () => void;
  /** The same button once paused */
  onResume?: () => void;
  /** Height of the messages in px while the plan is under them; side by side they match the plan and the context */
  maxHeight?: number;
  /** Extra class on the root */
  className?: string;
};
const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function LiveSession({ agents, messages, task, steps: given, status = "running", startedAt, context, live, logos, focusAgent, onFocusAgentChange, onSend, onPause, onResume, maxHeight = 560, className }: LiveSessionProps) {
  const [focus, setFocus] = useControllable<string | null>(focusAgent, null, onFocusAgentChange);
  const steps = given.filter((s, i) => given.findIndex((o) => o.id === s.id) === i);
  const plan = useRef<HTMLDivElement>(null);
  const known = focus !== null && agents.some((a) => a.id === focus);
  // Agent Steering doesn't know who works on a step, so its rows are marked from here
  useLayout(() => {
    plan.current?.querySelectorAll<HTMLElement>(".ax-agent-steering__plan > li").forEach((row, i) => {
      const who = steps[i]?.agent, name = who === "you" ? "You" : agents.find((a) => a.id === who)?.name;
      if (name) row.dataset.who = name; else delete row.dataset.who;
      row.toggleAttribute("data-off", known && !!steps.length && who !== focus);
    });
  });
  return (
    <section className={cx("ax ax-live-session", className)} aria-label={task ?? "Live session"}>
      <Styles id="live-session" css={css} />
      <div className="ax-live-session__grid" style={{ "--ax-live-session-height": `${maxHeight}px` } as CSSProperties}>
        <div className="ax-live-session__stream">
          <CollaborationStream agents={agents} messages={messages} task={task} live={live} logos={logos} focusAgent={focus} onFocusAgentChange={setFocus} onSend={onSend} maxHeight={maxHeight} />
        </div>
        <div ref={plan} className="ax-live-session__side">
          <AgentSteering title={task ?? "Plan"} steps={steps} status={status} startedAt={startedAt} onPause={onPause} onResume={onResume} />
          {context && <ContextWindow {...context} />}
        </div>
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-live-session { container: ax-live-session / inline-size; width: 100%; }
.ax-live-session__grid { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 12px; min-height: 460px; }
.ax-live-session__stream { position: relative; min-width: 0; }
.ax-live-session__stream > .ax-collaboration-stream { position: absolute; inset: 0; display: flex; flex-direction: column; max-width: none; }
.ax-live-session__stream .ax-collaboration-stream__list { flex: 1; height: auto !important; max-height: none !important; min-height: 0; }
.ax-live-session__side { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 12px; min-width: 0; }
.ax-live-session__side > .ax-card { max-width: none; }
/* Messages go through the stream's composer */
.ax-live-session :is(.ax-agent-steering__field, .ax-agent-steering__hint) { display: none; }
.ax-live-session .ax-agent-steering__plan > li { transition: opacity .2s; }
.ax-live-session .ax-agent-steering__plan > li:last-child { padding-bottom: 0; }
.ax-live-session .ax-agent-steering__plan > li[data-off] { opacity: .35; }
.ax-live-session .ax-agent-steering__plan > li[data-who]::after { content: attr(data-who); display: block; font-size: 12px; line-height: 17px; color: var(--x-muted); }
@container ax-live-session (max-width: 859px) {
  .ax-live-session__grid { grid-template-columns: minmax(0, 1fr); min-height: 0; }
  .ax-live-session__stream > .ax-collaboration-stream { position: relative; inset: auto; }
  .ax-live-session__stream .ax-collaboration-stream__list { flex: none; height: var(--ax-live-session-height) !important; }
}
@container ax-live-session (min-width: 640px) and (max-width: 859px) { .ax-live-session__side:has(> :nth-child(2)) { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { .ax-live-session .ax-agent-steering__plan > li { transition: none; } }
`;
