# Settings / Billing

> Billing in the settings: the plan with the upcoming bill and usage, plans with monthly or yearly pricing and an add-on, billing address and card, invoices and cancel

- **Category:** Screens / App screens
- **Exports:** `SettingsSubscriptionScreen`
- **Live Reference:** https://www.affectui.com/screens/settings-subscription

## When to use

- The billing page of an app's settings - plan, usage, invoices and payment in one place
- Seat-based plans with add-ons and a monthly or yearly price

## When not to use

- A public pricing page - use the Pricing Plans block
- Your own profile - use Settings / Profile

## Usage

```tsx
import { SettingsSubscriptionScreen } from "@/components/affectui/screens/SettingsSubscription";

export default function Page() {
  return <SettingsSubscriptionScreen onNavigate={(label) => router.push(routes[label])} />;
}
```

## Props

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| onNavigate | `(label: string) => void` |  | Called with a settings page - "Members" from Manage members and the seats' +, or "Back to app" |
| workspace | `string` | `"Acme"` | Workspace name, used by the shell |
| subscription | `SettingsSubscriptionValues` |  | The plan, usage, card, address and invoices - a sample when left out |
| onSave | `(subscription: SettingsSubscriptionValues) => void` |  | Called with everything after a new plan, period, add-on or address, and after cancel or resume |
| onUpdateCard | `() => void` |  | Update card was pressed: open your payment provider's page - this screen never asks for card numbers |
| onDownload | `(invoice: SettingsSubscriptionInvoice) => void` |  | Download on an invoice |
| user | `{ name: string; avatar?: string }` |  | Account at the bottom of the sidebar |
| loading | `boolean` |  | While billing loads: the plan, the upcoming bill, usage, billing details and invoices as gray shapes in the shape of the real ones |
| empty | `boolean` |  | A new subscription: plan and usage stay, the history shows “No invoices yet” with a Preview first bill button |
| className | `string` |  | Extra class on the root |

## Accessibility

- Usage bars carry their share as a label; tables use table roles
- Show details and Compare plans are buttons with aria-expanded
- Cancel asks first in a small dialog; every action is announced in a status toast

## Responsive

- Fills its container - give it the full viewport height in your app
- In narrow panels the plan, cards and details stack and usage goes two by two
- Dark mode built in, from the App Shell tokens
