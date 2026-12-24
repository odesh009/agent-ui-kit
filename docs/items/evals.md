# Evals

> Prompt evaluation dashboard: pass rate by version, reviewable prompt changes and test cases you can re-run

- **Category:** Screens / App screens
- **Exports:** `EvalsScreen`
- **Live Reference:** https://www.affectui.com/screens/evals

## When to use

- Eval dashboards for prompts, agents or LLM features
- Comparing prompt or model versions against a fixed test suite

## When not to use

- Live production monitoring of single requests - use a log or trace view

## Usage

```tsx
import { EvalsScreen } from "@/components/affectui/screens/Evals";

export default function Page() {
  return <EvalsScreen workspace="Acme" user={{ name: "Alex Morgan" }} onNavigate={(label) => router.push(routes[label])} />;
}
```

## Props

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| onNavigate | `(label: string) => void` |  | Called with the label of a sidebar item |
| workspace | `string` | `"Acme"` | Workspace name in the sidebar |
| user | `{ name: string; avatar?: string }` | `{ name: "Alex Morgan" }` | Account at the bottom of the sidebar |
| loading | `boolean` |  | While your data loads: gray key figures, chart, prompt change and test case rows in the shape of the real ones; the header, filters and Run eval stay |
| empty | `boolean` |  | A new prompt with no test cases: the header stays at v1, key figures, chart and prompt change hide, and the test cases show “No test cases yet” with an Add test case button |
| onAddCase | `() => void` |  | Called by the Add test case buttons. Left out, a small form adds one on the screen |
| className | `string` |  | Extra class on the root |
| title | `string` | `"Support agent"` | Name of the prompt |
| cases | `{ id; name; tag; input; expected; got; passed: boolean[] }[]` |  | The test cases, with a result per version, oldest first |
| prompt | `{ current: string; suggested: string }` |  | The prompt as it is and as it is suggested |
| onRun | `(prompt: string) => void \| Promise<Record<string, boolean>>` |  | Run eval was pressed. A promise with the results by case id shows them; left out, a sample run plays |

## Accessibility

- Sidebar items, the version menu, filters and Run eval are real buttons with labels
- Test case rows are focusable and select with Enter or Space
- Prompt changes are reviewed with the keyboard: Tab between changes, Y accepts, N rejects
- Icons are decorative and hidden from screen readers

## Responsive

- Fills its container - give it the full viewport height in your app
- Below 1000px the right column moves under the table; the table scrolls sideways on phones
- Dark mode built in: switches when an ancestor (usually <html>) has the class dark or data-theme="dark"; colors are CSS variables on .ui-as
