"use client";

/*
 * App Shell – the frame every screen sits in: sidebar, page and a work area with tabs. The code is in lib/shell.tsx,
 * the viewers in lib/artifacts.tsx; docs/SHELL.md shows how to write a screen on top of it.
 */

export { AppShell, SettingsShell, useWorkArea, useShell, useShellWorkArea, useNotify, PageHeader, PageToolbar, PageTabs, ArtifactChips, agentNav, appNav } from "../lib/shell";
export type { AppShellProps, SettingsShellProps, ShellUser, ShellNavItem, ShellGroup, ShellChat, ShellChatAction, ShellSize, ShellLayout, ShellHeader, ShellIconName, ShellNotify, WorkspaceTool, WorkspaceSource, NewTabOptions, WorkArea, WorkAreaTab, WorkAreaOptions } from "../lib/shell";
export { ArtifactView } from "../lib/artifacts";
export type { ShellArtifact, ArtifactViewProps, ArtifactFile, ArtifactBlock, SheetOptions, SheetCellStyle, SheetFormat } from "../lib/artifacts";
