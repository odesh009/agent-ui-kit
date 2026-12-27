# Agent Health Card

> A two-line summary of agent reliability that opens into aligned health strips.

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| agents | HealthAgent[] | – | Agents with time ordered slots of runs, failures, response time and optional note. |
| title | string | Automatic | Heading derived from agent states. |
| bars | number | 40 | Maximum bars per agent, up to 120. |
| open | boolean | – | Controlled expanded state. |
| defaultOpen | boolean | true | Initial expanded state. |
| onOpenChange | (open: boolean) => void | – | Called when expanded state changes. |
| className | string | – | Root class. |

Each agent can provide `status`, `color`, and `logo`. Status otherwise follows the failure rate in the last three slots.
