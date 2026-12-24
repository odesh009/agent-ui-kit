import { InlineDiff } from "../../src/components/inline-diff";
import type { Demo } from "../demos";

export default { component: InlineDiff, props: { label: "Suggested by AI · Make it shorter",
  original: "We are very excited to announce that the new export feature is now available for all of our customers. You can download your reports as PDF, and it will usually take less than a minute.",
  suggested: "The new export feature is now live for all customers. You can download your reports as PDF or CSV, and it usually takes under a minute." } } satisfies Demo;
