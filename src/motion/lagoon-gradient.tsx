"use client";
import { FoldedGradient, type FoldedGradientProps, type GradientColors } from "../lib/folded-gradient";

export type LagoonGradientProps = FoldedGradientProps;
const LIGHT: GradientColors = ["#f7fcfd", "#c5ecf0", "#6fc7d8", "#1f7fa8", "#8ee0b8"];
const DARK: GradientColors = ["#0c1316", "#123640", "#1f6d80", "#37a3b8", "#1f7058"];

/** A calm, watery backdrop of folded color. Colors: --ui-lgr-paper, -light, -mid, -deep and -accent */
export const LagoonGradient = (props: LagoonGradientProps) => <FoldedGradient prefix="lgr" light={LIGHT} dark={DARK} seed={8.2} {...props} />;
