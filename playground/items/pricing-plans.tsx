import { PricingPlans } from "../../src/blocks/pricing-plans";
import type { Demo } from "../demos";

export default {
  component: PricingPlans,
  props: {
    subtitle: "Start free, move up when your agents do more.",
    plans: [
      { name: "Starter", description: "For trying it on one workflow.", monthly: 0, yearly: 0, sync: "Syncs once a day", limits: [{ label: "Agents", value: 1 }, { label: "Runs a month", value: 200 }, { label: "Seats", value: 2 }], features: ["All integrations", "7 days of history", { label: "Approval rules", included: false }, { label: "Single sign-on", included: false }] },
      { name: "Team", description: "For teams that run agents every day.", badge: "Popular", monthly: 48, yearly: 38, unit: "per seat / month", sync: "Syncs every 5 minutes", limits: [{ label: "Agents", value: 12 }, { label: "Runs a month", value: 10000 }, { label: "Seats", value: "Unlimited" }], features: ["Everything in Starter", "Approval rules", "1 year of history", { label: "Single sign-on", included: false }], action: "Start 14-day trial" },
      { name: "Enterprise", description: "For companies with their own rules.", sync: "Syncs in real time", limits: [{ label: "Agents", value: "Unlimited" }, { label: "Runs a month", value: "Custom" }, { label: "Seats", value: "Unlimited" }], features: ["Everything in Team", "Single sign-on and SCIM", "Your own region", "A named engineer"] },
    ],
  },
} satisfies Demo;
