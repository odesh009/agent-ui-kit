import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { BeliefTrail, type BeliefSource } from "../../src/components/belief-trail";

const sources: BeliefSource[] = [
  { id: "wiki", title: "AI Act overview", domain: "Notion", belief: 68, note: "Chatbots must tell people they talk to an AI" },
  { id: "thread", title: "#legal - are support bots minimal risk?", domain: "Slack", belief: 55, note: "The team disagreed" },
  { id: "memo", title: "Law firm memo on customer-facing bots", domain: "Google Drive", belief: 74, note: "Article 50 covers them", href: "#memo" },
  { id: "faq", title: "Commission FAQ on transparency", domain: "europa.eu", belief: 74 },
  { id: "case", title: "How a competitor labels its bot", domain: "Web", belief: 88, note: "Labelled since August" },
];
function Run(props: any) {
  const [n, setN] = useState(3.5);
  useEffect(() => { const t = setInterval(() => setN((i) => (i > 6 ? 0.5 : i + 0.5)), 1400); return () => clearInterval(t); }, []);
  const read = Math.floor(n);
  return <BeliefTrail {...props} sources={sources.slice(0, read + 1).map((s, i) => (i < read ? s : { ...s, belief: undefined }))} />;
}
export default { component: BeliefTrail, props: { question: "Does the AI Act apply to our support chatbot?", expected: 5 }, render: (p) => <Run {...p} /> } satisfies Demo;
