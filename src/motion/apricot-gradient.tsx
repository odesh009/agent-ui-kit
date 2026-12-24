"use client";
import { FoldedGradient, type FoldedGradientProps, type GradientColors } from "../lib/folded-gradient";

export type ApricotGradientProps = FoldedGradientProps;
const LIGHT: GradientColors = ["#fffaf5", "#ffd9b0", "#ff9d5c", "#e8543a", "#ff7fa3"];
const DARK: GradientColors = ["#141010", "#4a2414", "#a34a1f", "#e0672f", "#8f2f4f"];

/** A warm, glowing backdrop of folded color. Colors: --ui-apg-paper, -light, -mid, -deep and -accent */
export const ApricotGradient = (props: ApricotGradientProps) => <FoldedGradient prefix="apg" light={LIGHT} dark={DARK} seed={1.3} {...props} />;
