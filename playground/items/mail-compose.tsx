import { useState } from "react";
import { MailCompose, type MailComposeProps } from "../../src/components/mail-compose";
import type { Demo } from "../demos";

function Draft(props: MailComposeProps) {
  const [writing, setWriting] = useState(true);
  return <MailCompose {...props} writing={writing} onWritten={() => { props.onWritten?.(); setWriting(false); }} onDraft={() => { props.onDraft?.(); setWriting(true); }} />;
}
const contacts = ["Noah Bennett", "Mila Novak", "Tom Okafor", "Ines Laurent", "Ravi Shah"].map((name) => ({ id: name.split(" ")[0].toLowerCase(), name, email: `${name.split(" ")[0].toLowerCase()}@northwind.example` }));
export default { component: MailCompose, props: { from: { id: "lena", name: "Lena Hoffmann", email: "lena@relay.example" }, to: contacts.slice(0, 3), contacts, subject: "Quick intro - 15 minutes next week?", agent: { id: "outreach-writer", name: "Outreach writer" }, model: { name: "Opus" }, models: [{ name: "Opus" }, { name: "Sonnet" }, { name: "Haiku" }],
  lines: [["Dear ", { variable: "first name", tone: "purple" }, ","], [], ["I saw that ", { variable: "company", tone: "blue" }, " is hiring its first support team. We help teams like yours answer the simple half on their own."], [], ["Worth a quick chat? Pick a time here ", { chip: "Lena - Call Intro", href: "https://example.com/lena" }], [], ["Best regards,"], ["Lena"]] }, render: (p) => <Draft {...p} /> } satisfies Demo;
