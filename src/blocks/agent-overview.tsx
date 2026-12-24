"use client";
import { useId, type ReactNode } from "react";
import { cx, Styles } from "../lib/core";
import { AgentTimeSplit, type AgentTimeSplitProps } from "../components/agent-time-split";
import { LatencyRange, type LatencyRangeProps } from "../components/latency-range";
import { RunTransit, type RunTransitProps } from "../components/run-transit";
import { RunWindow, type RunWindowProps } from "../components/run-window";
import { TokenBudget, type TokenBudgetProps } from "../components/token-budget";
import { ToolActivity, type ToolActivityProps } from "../components/tool-activity";

export type AgentOverviewProps = {
  /** Heading above the cards, e.g. the agent's name; without it there is no heading */
  title?: string;
  /** A quiet line under the heading, e.g. "This week" */
  subtitle?: string;
  /** The tools it used, day by day. Each card takes the props of its component; one left out takes no room */
  activity?: ToolActivityProps;
  /** Where its time went */
  timeSplit?: AgentTimeSplitProps;
  /** Tokens per run against a limit */
  budget?: TokenBudgetProps;
  /** How fast it answers, hour by hour */
  latency?: LatencyRangeProps;
  /** The job it carries right now */
  transit?: RunTransitProps;
  /** When it may run */
  window?: RunWindowProps;
  /** Extra class on the root */
  className?: string;
};

export function AgentOverview({ title, subtitle, activity, timeSplit, budget, latency, transit, window: slot, className }: AgentOverviewProps) {
  const id = useId();
  // What it did, what it costs, what's next
  const cards: [string, ReactNode][] = [
    ["activity", activity && <ToolActivity {...activity} />],
    ["time", timeSplit && <AgentTimeSplit {...timeSplit} />],
    ["budget", budget && <TokenBudget {...budget} />],
    ["latency", latency && <LatencyRange {...latency} />],
    ["transit", transit && <RunTransit {...transit} />],
    ["window", slot && <RunWindow {...slot} />],
  ];
  const shown = cards.filter(([, card]) => card);
  return (
    <section className={cx("ax ax-agent-overview", className)} aria-label={title ? undefined : "Agent overview"} aria-labelledby={title ? id : undefined}>
      <Styles id="agent-overview" css={css} />
      {(title || subtitle) && <header>{title && <h2 id={id}>{title}</h2>}{subtitle && <p className="ax-muted">{subtitle}</p>}</header>}
      {shown.length > 0 ? <div className="ax-agent-overview__cards">{shown.map(([key, card]) => <div key={key}>{card}</div>)}</div> : <p className="ax-muted">Nothing to show yet</p>}
    </section>
  );
}

const css = /* css */ `
.ax-agent-overview { container-type: inline-size; width: 100%; }
.ax-agent-overview > header { margin-bottom: 14px; }
.ax-agent-overview h2 { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; }
.ax-agent-overview > header p, .ax-agent-overview > p { margin: 0; }
.ax-agent-overview__cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 1fr; gap: 12px; }
.ax-agent-overview__cards > div { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; }
.ax-agent-overview__cards > div > .ax-card { max-width: none; height: 100%; display: flex; flex-direction: column; }
/* What a shorter card has left over goes above and below its content */
.ax-agent-overview__cards > div > .ax-card > :is(header, .ax-agent-time-split__head) + * { margin-top: auto; }
.ax-agent-overview__cards > div > .ax-card::after { content: ""; margin-top: auto; }
.ax-agent-overview .ax-agent-time-split { padding-top: 10px; }
@container (max-width: 719px) { .ax-agent-overview__cards { grid-template-columns: minmax(0, 1fr); } }
`;
