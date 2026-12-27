// Keep the same SVG command sequence through alignment so CSS can interpolate d.
export function branch(x: number, y: number, endX: number, endY: number, radius = 7) {
  const mid = (y + endY) / 2;
  const r = Math.min(radius, Math.abs(endX - x) / 2, Math.abs(mid - y));
  const dx = Math.sign(endX - x) * r, dy = Math.sign(endY - y) * r;
  return `M${x} ${y}V${mid - dy}Q${x} ${mid} ${x + dx} ${mid}H${endX - dx}Q${endX} ${mid} ${endX} ${mid + dy}V${endY}`;
}
