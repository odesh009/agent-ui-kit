# Integrations

> App directory with a sticky header, categories, search and connect states

- **Category:** Screens / App screens
- **Exports:** `IntegrationsScreen`
- **Live Reference:** https://www.affectui.com/screens/integrations

## When to use

- Settings or marketplace pages that list apps to connect
- Showing which tools are connected at a glance

## When not to use

- Fewer than six apps - a simple list is enough

## Usage

```tsx
import { IntegrationsScreen } from "@/components/affectui/screens/Integrations";

export default function Page() {
  return <IntegrationsScreen workspace="Acme" user={{ name: "Alex Morgan" }} onNavigate={(label) => router.push(routes[label])} />;
}
```

## Props

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| onNavigate | `(label: string) => void` |  | Called with the label of a sidebar item or project |
| workspace | `string` | `"Acme"` | Workspace name in the sidebar |
| user | `{ name: string; avatar?: string }` | `{ name: "Alex Morgan" }` | Account at the bottom of the sidebar |
| loading | `boolean` |  | While your data loads: two sections of gray rows in the shape of the integrations (the shared Skeleton), so nothing jumps when the data lands |
| empty | `boolean` |  | No integrations at all: the title, tabs, search and Request stay, the list shows “No integrations yet” with a short line and a Request integration button that opens the request form; loading wins when both are on |
| className | `string` |  | Extra class on the root |
| apps | `{ id; name; description; category; logo?; color?; connected?; account?; can?: string[] }[]` |  | The apps; `can` is what one may do once connected |
| onConnect | `(app) => void \| Promise<unknown>` |  | Connect was pressed. The button stays busy until a promise settles; a rejection leaves the app unconnected |
| onDisconnect | `(app) => void` |  | Disconnected in the panel on the right |
| onRequest | `({ name, reason }) => void` |  | The request form was sent |

## Accessibility

- Sidebar items, projects and the collapse toggle are real buttons with labels
- Icons are decorative and hidden from screen readers

## Responsive

- Fills its container - give it the full viewport height in your app
- Dark mode built in: switches when an ancestor (usually <html>) has the class dark or data-theme="dark"; colors are CSS variables on .ui-as
