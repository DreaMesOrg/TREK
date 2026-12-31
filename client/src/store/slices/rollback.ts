/**
 * Undoing one optimistic write without undoing anything else.
 *
 * A slice that put its whole pre-write list back on a failed request also threw away
 * whatever arrived while that request was running: another traveller's new item was
 * gone from the screen until the next reload, and one they had deleted came back.
 * These put back only what the failed write itself took or moved.
 */

/** `rows` with the removed row back where `before` had it, unless it is there again already. */
export function putRowBack<T extends { id: number }>(rows: T[], before: readonly T[], id: number): T[] {
  const at = before.findIndex((row) => row.id === id);
  if (at === -1 || rows.some((row) => row.id === id)) return rows;
  // Behind the nearest row that stood in front of it and is still here.
  let insertAt = 0;
  for (let i = at - 1; i >= 0; i--) {
    const neighbour = rows.findIndex((row) => row.id === before[i].id);
    if (neighbour !== -1) {
      insertAt = neighbour + 1;
      break;
    }
  }
  return [...rows.slice(0, insertAt), before[at], ...rows.slice(insertAt)];
}

/**
 * `rows` in the order `before` had them, with the position that order gave each. Rows
 * that came in since stay behind them, rows that went since stay gone, and every other
 * field keeps the value it has now.
 */
export function putOrderBack<
  K extends 'sort_order' | 'order_index',
  T extends { id: number } & { [P in K]?: number | null },
>(rows: T[], before: readonly T[], field: K): T[] {
  const now = new Map(rows.map((row) => [row.id, row]));
  const known = new Set(before.map((row) => row.id));
  const restored = before.flatMap((old) => {
    const row = now.get(old.id);
    return row ? [{ ...row, [field]: old[field] }] : [];
  });
  return [...restored, ...rows.filter((row) => !known.has(row.id))];
}
