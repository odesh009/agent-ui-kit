import type { Demo } from "../demos";
import { CaseModel, type CaseFile } from "../../src/components/case-model";

const cases: CaseFile[] = [
  {
    id: "4821", name: "Claim #4821", detail: "Water damage in a kitchen",
    stages: [{ id: "intake", label: "Intake" }, { id: "check", label: "Assessment" }, { id: "settle", label: "Settlement" }],
    items: [{ id: "form", label: "Claim form" }, { id: "policy", label: "Policy" }, { id: "photos", label: "Photos", at: 4000 }],
    tasks: [
      { id: "read", stage: "intake", label: "Read the claim", kind: "agent", by: "Intake agent", entry: ["form"] },
      { id: "cover", stage: "intake", label: "Check the coverage", kind: "tool", by: "Policy database", entry: ["read"] },
      { id: "assess", stage: "check", label: "Assess the damage", kind: "agent", by: "Vision agent", entry: ["read", "photos"], takes: 3600 },
      { id: "visit", stage: "check", label: "Visit the site", kind: "person", by: "Jonas Weber", entry: ["assess"], optional: true },
      { id: "approve", stage: "settle", label: "Approve the payout", kind: "person", by: "Mara Lindqvist", entry: ["cover", "assess"] },
      { id: "pay", stage: "settle", label: "Send the payout", kind: "tool", by: "Bank transfer", entry: ["approve"] },
    ],
    milestones: [{ id: "covered", stage: "intake", label: "Covered", entry: ["cover"] }, { id: "settled", stage: "settle", label: "Claim settled", entry: ["pay"] }],
  },
  {
    id: "4830", name: "Claim #4830", detail: "Lost luggage",
    stages: [{ id: "a", label: "Intake" }, { id: "b", label: "Settlement" }], items: [{ id: "report", label: "Airline report", at: 2000 }],
    tasks: [{ id: "match", stage: "a", label: "Match the report", kind: "agent", by: "Intake agent", entry: ["report"] }, { id: "ok", stage: "b", label: "Approve $420", kind: "person", by: "Mara Lindqvist", entry: ["match"] }],
    milestones: [{ id: "end", stage: "b", label: "Paid", entry: ["ok"] }],
  },
  { id: "4844", name: "Claim #4844", stages: [{ id: "a", label: "Intake" }], tasks: [{ id: "call", stage: "a", label: "Call the customer", kind: "person", by: "Lena Hart" }] },
];
export default { component: CaseModel, props: { cases, autoApprove: true, loop: true } } satisfies Demo;
