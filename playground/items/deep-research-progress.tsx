import { DeepResearchProgress } from "../../src/components/deep-research-progress";
import type { Demo } from "../demos";

export default { component: DeepResearchProgress, props: { question: "How are SaaS companies pricing AI agents in 2026?", agent: { id: "research", name: "Research agent", model: "Claude Opus 5.5" }, elapsed: 74, status: "running", rows: 4,
  sources: [
    { id: "a", title: "Billing for AI products", domain: "ledgerly.com", color: "#635bff", status: "read", sections: ["s1"], quote: "Most teams start with a flat fee and add usage once they know their costs.", mark: "flat fee" },
    { id: "b", title: "Usage survey of 400 vendors", domain: "saasreport.io", status: "read", sections: ["s1", "s2"], quote: "61% now meter at least one AI feature.", mark: "61%" },
    { id: "c", title: "Premium requests, explained", domain: "devtools.blog", color: "#1f8ded", status: "reading", sections: ["s2"], quote: "Every plan includes a monthly allowance of premium requests.", mark: "monthly allowance" },
    { id: "d", title: "Our price per resolution", domain: "helpfirst.com", status: "queued", sections: ["s3"] },
    { id: "e", title: "Ten pricing pages compared", domain: "pagewatch.net", status: "skipped" },
    { id: "f", title: "What buyers say about credits", domain: "procurely.com", status: "queued", sections: ["s3"] },
    { id: "g", title: "Margins of agent products", domain: "ledgerly.com", color: "#635bff", status: "queued", sections: ["s3"] } ],
  sections: [
    { id: "s1", title: "Pricing models in use", status: "done", summary: "Flat fee plus metered usage leads", words: 420, cites: ["a", "b"] },
    { id: "s2", title: "What the big platforms charge", status: "writing", summary: "Allowances per seat", words: 180, cites: ["b"] },
    { id: "s3", title: "Paying per outcome", status: "queued", deeper: true },
    { id: "s4", title: "What to charge first", status: "queued" } ] } } satisfies Demo;
