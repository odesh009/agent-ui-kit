import type { Demo } from "../demos";
import { SourceMap } from "../../src/components/source-map";

export default {
  component: SourceMap,
  props: {
    model: { id: "field-extractor", name: "Field extractor", subtitle: "Haiku 5" }, autoPlay: true,
    docs: [
      { id: "invoice", source: { name: "Gmail" }, title: "Invoice INV-20418 · November retainer", meta: "billing@northwind.example · Nov 30",
        text: "Hi Lena,\n\nPlease find attached invoice INV-20418 for the November retainer. The total due is $4,280.00, payable by December 15, 2026.\n\nThanks,\nNorthwind Studio",
        fields: [{ id: "invoice", label: "invoice_no", type: "string", value: "INV-20418", quote: "INV-20418" }, { id: "amount", label: "amount", type: "number", value: 4280, quote: "$4,280.00" }, { id: "due", label: "due_date", type: "date", value: "2026-12-15", quote: "December 15, 2026" }, { id: "vendor", label: "vendor", type: "string", value: "Northwind Studio", quote: "Northwind Studio" }, { id: "account", label: "account_id", type: "string", value: "ACME-0042", from: { source: "CRM", call: "accounts.find(northwind.example)", record: "ACME-0042" } }, { id: "po", label: "po_number", type: "string" }] },
      { id: "order", source: { name: "Slack" }, title: "#orders · reorder for Berlin", meta: "Jonas Weber · 09:41", text: "Can you reorder 40 chairs for the Berlin office? Same model as last time, delivery by the end of March if possible.",
        fields: [{ id: "qty", label: "quantity", type: "number", value: 40, quote: "40 chairs" }, { id: "site", label: "site", type: "string", value: "Munich", quote: "Berlin office", flag: { fixed: "Berlin" } }, { id: "date", label: "deliver_by", type: "date", value: "2027-03-31", quote: "end of March" }, { id: "price", label: "max_price", type: "number" }] },
    ],
  },
} satisfies Demo;
