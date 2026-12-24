import type { Demo } from "../demos";
import { OnboardingScreen } from "../../src/screens/onboarding";

export default { component: OnboardingScreen, fill: true, props: { defaultStep: 2, defaultInvites: ["jamie@acme.com"], workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" } } } satisfies Demo;
