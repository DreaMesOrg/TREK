import { sumMinor } from '@trek/shared';

/** One payer's part of an expense. */
export interface PayerAmount {
  user_id: number;
  amount: number;
}

/** The two people a recorded payment runs between. */
export interface SettlementParties {
  from_user_id: number;
  to_user_id: number;
}

/**
 * One row per payer. The table keys payers by (item, user), so the second row for
 * the same person was ignored on insert while the total still counted it, leaving
 * an expense whose total no payer accounts for. Added up in cents, as every
 * other money sum here is; a lone row keeps its amount untouched.
 */
export function mergePayers(payers: readonly PayerAmount[]): PayerAmount[] {
  const byUser = new Map<number, number[]>();
  for (const p of payers) if (p.amount) byUser.set(p.user_id, [...(byUser.get(p.user_id) ?? []), p.amount]);
  return [...byUser]
    .map(([user_id, amounts]) => ({ user_id, amount: amounts.length === 1 ? amounts[0] : sumMinor(amounts) / 100 }))
    .filter((p) => p.amount !== 0);
}

/** One entry per split member, the first one winning, as the insert always kept it. */
export function uniqueMembers<M extends { user_id: number }>(members: readonly M[]): M[] {
  const seen = new Set<number>();
  return members.filter((m) => !seen.has(m.user_id) && !!seen.add(m.user_id));
}
