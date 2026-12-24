import type { Demo } from "../demos";
import { OnboardingWebsiteScreen } from "../../src/screens/onboarding-website";

export default { component: OnboardingWebsiteScreen, fill: true, props: { defaultDomains: ["northwind.com"], autoType: "docs.northwind.com", email: "alex@northwind.com", product: "Lumen", autoFocus: false, step: 1, steps: 4 } } satisfies Demo;
