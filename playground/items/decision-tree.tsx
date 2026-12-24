import { DecisionTree } from "../../src/components/decision-tree";
import type { Demo } from "../demos";

export default { component: DecisionTree, props: { title: "Decisions", allowOther: true, decisions: [
  { id: "dupes", question: "3 customers have two active subscriptions – how should I proceed?", context: "All three signed up twice during the checkout outage.", agent: "Billing agent", model: "Sonnet 5.5", risk: "high", options: [
    { label: "Cancel the newer ones", pick: true, effects: ["Cancels 3 subscriptions · reversible", "Sends 3 emails"] },
    { label: "Refund the newer ones", effects: [["Refunds ", { text: "$147 · not reversible", note: "One charge is two cycles old.", source: "Stripe" }]], next: { question: "How should the money go back?", options: [{ label: "To the card", pick: true, effects: ["Takes 5 to 10 days"] }, { label: "As credit", effects: ["Available at once"] }] } },
    { label: "Ask the customers", effects: ["Sends 3 emails · waits for answers"] } ] },
  { id: "schema", question: "The migration locks the orders table. When should it run?", agent: "Database agent", risk: "medium", options: [
    { label: "Tonight at 02:00", pick: true, effects: ["About 40 s without new orders"] }, { label: "Now", effects: [[{ text: "Blocks checkout", note: "About 220 orders come in per hour right now." }, " for about 40 s"]] } ] },
] } } satisfies Demo;
