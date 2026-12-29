// A fresh map per settled viewport/result set. Input order is the service's
// current ranking policy. No persistent state, SDK calls or position changes.
export function visibleMarkerRanks(rows, keyOf, eligible = () => true) {
  const ranks = new Map()
  for (const row of rows ?? []) {
    if (!row || !eligible(row)) continue
    const key = keyOf(row)
    if (key == null || key === '' || ranks.has(key)) continue
    ranks.set(key, ranks.size + 1)
    if (ranks.size === 5) break
  }
  return ranks
}
