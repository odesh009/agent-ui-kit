"use client";

import { AppShell, ShellIcon, type AppShellProps } from "../lib/shell";
import { AxButton } from "../lib/core";

/* App Shell Flat – the App Shell edge to edge, split by hairlines, with one header line across the app. */

export type AppShellFlatProps = Omit<AppShellProps, "layout">;

export function AppShellFlat({ header, workspace = "Acme", active, onNavigate, ...rest }: AppShellFlatProps) {
  const top = header ?? {
    title: rest.chats?.find((c) => c.id === active)?.title ?? active ?? workspace,
    actions: <AxButton square aria-label="Share" onClick={() => onNavigate?.("Share")}><ShellIcon name="share" /></AxButton>,
  };
  return <AppShell {...rest} layout="flat" workspace={workspace} active={active} onNavigate={onNavigate} header={top} />;
}
