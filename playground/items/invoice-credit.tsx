import { InvoiceCredit } from "../../src/blocks/invoice-credit";
import type { Demo } from "../demos";

export default {
  component: InvoiceCredit,
  props: {
    seller: { name: "Northwind Labs", lines: ["12 Harbour Street", "Dublin, D02 X285", "VAT IE 6388047V"] },
    buyer: { name: "Fieldnote GmbH", lines: ["Lindenallee 4", "20259 Hamburg"] },
    invoiceNo: "INV-2041", creditNo: "CN-0117", invoiceDate: "Dec 1, 2026", dueDate: "Dec 15, 2026", period: "Nov 2026", currency: "$",
    lines: [
      { id: "plan", name: "Growth plan", qty: 1, rate: 1250, tax: 0.2 },
      { id: "seats", name: "Extra seats", qty: 6, rate: 25, tax: 0.2 },
      { id: "loyalty", name: "Loyalty discount", qty: 1, rate: -125, tax: 0.2 },
      { id: "api", name: "API calls (per 1k)", qty: 18420, rate: 0.042, tax: 0.2, group: "Metered usage" },
      { id: "storage", name: "Storage (GB)", qty: 640, rate: 0.12, tax: 0.2, group: "Metered usage" },
    ],
  },
} satisfies Demo;
