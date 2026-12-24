"use client";
import { FoldedGradient, type FoldedGradientProps, type GradientColors } from "../lib/folded-gradient";

export type IrisGradientProps = FoldedGradientProps;
const LIGHT: GradientColors = ["#fbfaff", "#ddd3ff", "#a993ff", "#6a4be0", "#ff9ad5"];
const DARK: GradientColors = ["#101018", "#29204d", "#5a43b0", "#8d72f0", "#8a3a7a"];

/** A soft, dreamy backdrop of folded color. Colors: --ui-irg-paper, -light, -mid, -deep and -accent */
export const IrisGradient = (props: IrisGradientProps) => <FoldedGradient prefix="irg" light={LIGHT} dark={DARK} seed={4.7} {...props} />;
