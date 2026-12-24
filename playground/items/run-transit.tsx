import type { Demo } from "../demos";
import { RunTransit } from "../../src/components/run-transit";

export default { component: RunTransit, props: { title: "Customer migration", from: { code: "Postgres", label: "prod-eu-1" }, to: { code: "Supabase", label: "eu-central-1" }, progress: 0.62, eta: 5 * 60_000, took: 14 * 60_000, status: "running", agent: { id: "migrator", name: "Migrator" } } } satisfies Demo;
