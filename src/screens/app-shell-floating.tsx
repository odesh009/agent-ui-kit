"use client";

import { AppShell, type AppShellProps } from "../lib/shell";

/* App Shell Floating – the App Shell with the sidebar as its own white card on the gray page, the work area mirrored. */

export type AppShellFloatingProps = Omit<AppShellProps, "layout">;

export const AppShellFloating = ({ workspace = "Acme", ...rest }: AppShellFloatingProps) => <AppShell {...rest} layout="floating" workspace={workspace} />;
