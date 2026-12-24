import type { Demo } from "../demos";
import { OnboardingToneScreen } from "../../src/screens/onboarding-tone";

export default { component: OnboardingToneScreen, fill: true, props: { domain: "northwind.com", aliases: ["Northwind Co."], defaultTone: "friendly", defaultLength: "balanced", defaultHandover: true, email: "alex@northwind.com", product: "Lumen", autoFocus: false, step: 3, steps: 4 } } satisfies Demo;
