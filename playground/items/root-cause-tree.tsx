import type { Demo } from "../demos";
import { RootCauseTree } from "../../src/components/root-cause-tree";

export default {
  component: RootCauseTree,
  props: {
    failure: {
      id: "failure", title: "Checkout tests failing", detail: "4 of 12 tests", verdict: "Totals are off by the size of the coupon.",
      children: [
        { id: "stripe", title: "Stripe API errors", status: "ruled-out", verdict: "Every call came back 200.", at: 12_000, evidence: { kind: "Log", source: "stripe.log", content: "POST /v1/checkout/sessions 200 184ms\nPOST /v1/coupons 200 96ms" } },
        { id: "coupon", title: "Coupon not applied", gate: "and", status: "confirmed", at: 31_000, verdict: "Both changes together drop the discount.", children: [
          { id: "percent", title: "Percent sent as amount", status: "confirmed", at: 42_000, verdict: "20% became 20 cents after the rename.", files: ["src/checkout/coupon.ts", "src/checkout/types.ts", "tests/coupon.test.ts"], evidence: { kind: "Diff", source: "src/checkout/coupon.ts", content: "@@ createCoupon @@\n- amount_off: discount.value,\n+ percent_off: discount.value," } },
          { id: "recompute", title: "Total recomputed after", status: "confirmed", at: 58_000, verdict: "The total is rebuilt from the line items and forgets the coupon.", files: ["src/checkout/total.ts"], evidence: { kind: "Tool call", source: "run_tests", content: "expected 80.00\nreceived 99.80" } },
        ] },
        { id: "cache", title: "Stale price cache", status: "open" },
      ],
    },
  },
} satisfies Demo;
