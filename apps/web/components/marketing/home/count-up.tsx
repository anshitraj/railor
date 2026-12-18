export function CountUp({ value }: { value: number }) {
  return <span>{value.toLocaleString("en-US", { maximumFractionDigits: 0 })}</span>;
}
