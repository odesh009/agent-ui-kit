import { ClientContext } from "../../src/blocks/client-context";
import type { Demo } from "../demos";

// Shows its sample clients
export default { component: ClientContext, props: { me: { name: "Lena Hart" } } } satisfies Demo;
