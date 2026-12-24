import type { Demo } from "../demos";
import { AccountsDatabaseScreen } from "../../src/screens/accounts-database";

export default { component: AccountsDatabaseScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
