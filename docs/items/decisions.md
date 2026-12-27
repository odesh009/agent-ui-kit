# Agent Decisions

> Full-page inbox for decisions from agents, with email, code, images, document, and custom content.

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| items | DecisionItem[] | Sample items | Ordered decisions. |
| defaultSelected | string | First item | Initial selected id. |
| onDecide | (item, answer) => void | – | Called when an answer is chosen. |
| onUndo | (item) => void | – | Called when an answer is reversed. |
| onNavigate | (label) => void | – | Sidebar navigation. |
| workspace | string | Workspace | Sidebar workspace. |
| user | ShellUser | Alex Morgan | Sidebar account. |
| loading | boolean | false | Loading state. |
| empty | boolean | false | Empty state. |
| className | string | – | Root class. |
