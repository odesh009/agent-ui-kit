# Agent Incident Card

> A failing agent, its trend, likely cause, recent errors, and an action to recover.

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| title | string | – | Incident heading. |
| agent | { id, name, color? } | – | Agent identity. |
| status | ongoing, recovering, resolved | ongoing | Current state. |
| points | IncidentPoint[] | – | Timestamped values. |
| usual | number | .02 | Baseline. |
| format | (value: number) => string | Percent | Value formatter. |
| startedAt / endedAt | number | – | Incident timestamps. |
| changes | IncidentChange[] | – | Changes marked on chart. |
| cause | { title, detail?, icon? } | – | Likely cause. |
| affected | number | – | Failed run count. |
| runs | IncidentRun[] | – | Recent failed runs. |
| action | { label, busy?, done? } | – | Recovery button labels. |
| onAction | () => void or Promise | – | Recovery callback. |
| onViewRuns | () => void | – | View runs callback. |
| open / defaultOpen | boolean | – | Expanded state. |
| onOpenChange | (open: boolean) => void | – | Expansion callback. |
| className | string | – | Root class. |
