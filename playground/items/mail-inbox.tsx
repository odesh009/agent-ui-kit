import type { Demo } from "../demos";
import { MailInboxScreen } from "../../src/screens/mail-inbox";

export default { component: MailInboxScreen, fill: true, props: { workspace: "Acme", loading: false, empty: false } } satisfies Demo;
