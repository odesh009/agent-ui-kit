# Agent Observability Stack

> A compact stack of signals with one expanded live view.

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| signals | AgentSignal[] | – | Ordered signals with id, title, value, view, facts, agent, time, icon and color. |
| autoPlay | boolean | true | Automatically advance. |
| interval | number | 4800 | Milliseconds per signal, at least 2000. |
| label | string | Agent observability | Accessible label. |
| onChange | (signal, index) => void | – | Called when the active signal changes. |
| className | string | – | Root class. |
