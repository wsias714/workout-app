/* Y axis for a strength chart: round numbers just outside the data, so a change is visible. */
const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];

export function yAxis(values: number[], maxGaps = 4): { domain: [number, number]; ticks: number[] } {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) { lo = Math.max(0, lo - 5); hi += 5; }
  const fit = (step: number) => [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
  const step = STEPS.find((s) => { const [a, b] = fit(s); return (b - a) / s <= maxGaps; }) ?? Math.ceil((hi - lo) / maxGaps);
  const [a, b] = fit(step);
  const ticks: number[] = [];
  for (let t = a; t <= b; t += step) ticks.push(t);
  return { domain: [a, b], ticks };
}
