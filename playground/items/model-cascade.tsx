import { useEffect, useState } from "react";
import { ModelCascade, type CascadeItem, type ModelCascadeProps } from "../../src/components/model-cascade";
import type { Demo } from "../demos";

const docs = [["Gmail", "Invoice INV-2041 · Acme Supplies", "Total due $1,284.00 by Jan 12, net 30.", "$1,284.00"], ["Scan", "Receipt, photographed", "Handwritten total, partly covered by a stamp. Looks like 86.40 or 88.40.", "$86.40"], ["Upload", "Statement · Northwind Freight", "Opening balance 4,120.00, three shipments, one credit note, closing balance 5,310.50.", "$5,310.50"], ["Gmail", "Invoice 7781 · Studio Pine", "Logo work, second half. Please pay $640.00.", "$640.00"]];
const item = (i: number): CascadeItem => { const d = docs[i % 4]; return { id: `doc_${i}`, tier: i % 23 === 9 ? "finance" : i % 7 === 2 ? "large" : "jev", source: { name: d[0] }, title: d[1], text: d[2], output: { name: "total", value: d[3] } }; };
function Stream(props: ModelCascadeProps) {
  const [items, setItems] = useState(props.items);
  useEffect(() => { const timer = setInterval(() => setItems((old) => [...old.slice(-119), item(Number(old.at(-1)!.id.slice(4)) + 1)]), 4200); return () => clearInterval(timer); }, []);
  return <ModelCascade {...props} items={items} />;
}
export default { component: ModelCascade, props: { items: Array.from({ length: 94 }, (_, i) => item(i)), tiers: [{ id: "jev", name: "Jev", subtitle: "Typed extraction", tone: "blue", latencyMs: 0.4, costPer1k: 0.02 }, { id: "large", name: "Large model", subtitle: "Reads the messy ones", tone: "purple", latencyMs: 2100, costPer1k: 9 }, { id: "finance", name: "Finance team", subtitle: "Checks what's left", kind: "person", tone: "pink", latencyMs: 360000, costPer1k: 140 }] }, render: (p) => <Stream {...p} /> } satisfies Demo;
