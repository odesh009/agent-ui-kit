import { ExtractionReview } from "../../src/components/extraction-review";
import type { Demo } from "../demos";

export default { component: ExtractionReview, props: { model: { id: "field-extractor", name: "Field extractor", subtitle: "Haiku 5.5" },
  docs: [
    { id: "order", short: "Broken lamp", source: { name: "Intercom" }, meta: "Maya Chen · 9:12", title: "My order arrived broken", text: "Hey, my order #48213 arrived today and the glass lamp is cracked. I'd like my money back.\n\nCan you tell me how long that takes?", fields: [
      { id: "order", label: "order_id", type: "string", value: "48213", quote: "#48213" }, { id: "item", label: "item", type: "string", value: "Glass lamp", quote: "glass lamp" }, { id: "refund", label: "wants_refund", type: "boolean", value: true, quote: "I'd like my money back" },
      { id: "total", label: "order_total", type: "number", value: "189.00", from: { source: "Orders", call: 'orders.get("48213")', record: "Order #48213 · $189.00" } }, { id: "photo", label: "photo_url", type: "string" } ] },
    { id: "invoice", short: "November invoice", source: { name: "Gmail" }, title: "Invoice INV-20418", text: "Please find attached invoice INV-20418. The total due is $4,280.00, payable by December 15, 2026.", fields: [
      { id: "no", label: "invoice_no", type: "string", value: "INV-20418", quote: "INV-20418" }, { id: "amount", label: "amount", type: "number", value: 4280, quote: "$4,280.00" }, { id: "account", label: "account_id", type: "string", value: "ACME-0042", from: { source: "CRM", call: 'accounts.find({ name: "Acme" })', record: "Acme GmbH · ACME-0042" } } ] } ],
  cases: [{ id: "c1", field: "account_id", source: "CRM", wrong: "ACME-0017", right: "ACME-0042", reason: "Wrong record", lesson: "Match the domain before taking account_id from CRM", avoided: 6 }, { id: "c2", field: "due_date", source: "Gmail", wrong: "2026-05-12", right: "2026-12-05", reason: "Misread", lesson: "Read due_date in the sender's date format", avoided: 14 }] } } satisfies Demo;
