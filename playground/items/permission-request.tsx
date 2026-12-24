import { Icon } from "../../src/lib/core";
import { PermissionRequest } from "../../src/components/permission-request";
import type { Demo } from "../demos";

export default { component: PermissionRequest, props: { agent: { name: "Coder", model: "GPT-6 Sol" }, action: "push to main", target: "acme/web", toolIcon: <Icon name="globe" size={13} />, risk: "risky", reason: "The fix for the flaky checkout test passed review and all checks.",
  preview: [{ id: "a", label: "src/checkout/cart.ts", meta: "+12 −4" }, { id: "b", label: "src/checkout/cart.test.ts", meta: "+38 −2" }, { id: "c", label: "Deploys to production after the merge" }, { id: "d", label: "Closes issue 482" }] } } satisfies Demo;
