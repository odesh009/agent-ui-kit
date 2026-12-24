"use client";

import { AppShell, type AppShellProps } from "../lib/shell";

/* App Shell Island – the App Shell with the sidebar as its own gray panel set into the white page, the work area mirrored. */

export type AppShellIslandProps = Omit<AppShellProps, "layout">;

export const AppShellIsland = ({ workspace = "Acme", ...rest }: AppShellIslandProps) => <AppShell {...rest} layout="island" workspace={workspace} />;
