import type { Demo } from "../demos";
import { OnboardingBrandScreen } from "../../src/screens/onboarding-brand";

export default { component: OnboardingBrandScreen, fill: true, props: { domain: "northwind.com", autoType: "Northwind Co.", email: "alex@northwind.com", product: "Lumen", autoFocus: false, step: 2, steps: 4 } } satisfies Demo;
