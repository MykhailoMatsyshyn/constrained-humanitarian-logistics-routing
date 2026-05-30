/** Decimal separator for road-sign-style values (EU/UA). */
export function formatWidthSignValue(
  n: number,
  decimal: "," | "." = ",",
): string {
  if (Number.isInteger(n) || Math.abs(n - Math.round(n)) < 0.01) {
    return String(Math.round(n));
  }
  return n.toFixed(1).replace(".", decimal);
}
