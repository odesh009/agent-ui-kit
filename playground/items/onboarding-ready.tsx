import type { Demo } from "../demos";
import { OnboardingReadyScreen } from "../../src/screens/onboarding-ready";

export default { component: OnboardingReadyScreen, fill: true, props: { domains: ["northwind.com", "docs.northwind.com"], aliases: ["Northwind Co."], tone: "friendly", length: "balanced", handoverTo: "support@northwind.com", email: "alex@northwind.com", product: "Lumen", autoFocus: false, step: 4, steps: 4 } } satisfies Demo;
