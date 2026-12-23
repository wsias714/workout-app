export function extendRest(rest: { left: number; total: number; end?: number }) {
  return { ...rest, left: rest.left + 30, total: rest.total + 30, end: (rest.end ?? Date.now()) + 30000 };
}
