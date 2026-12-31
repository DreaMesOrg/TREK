import { RESERVATION_METADATA } from '../../db/json-columns';
import { decodeJson, encodeJson } from '../../utils/json-column';

/**
 * A booking's metadata for the copy of its trip. A connection files each leg under
 * a day of the trip (`dep_day_id`/`arr_day_id`), so the copy's legs have to name the
 * copy's days: left as they were they pointed at the source trip, and the copy drew
 * the legs on no day at all. Metadata without such legs is handed back as stored.
 */
export function copiedBookingMetadata(
  metadata: string | null,
  reservationId: number,
  dayMap: ReadonlyMap<number, number>,
): string | null {
  if (!metadata) return metadata;
  const meta = decodeJson(RESERVATION_METADATA, metadata, `reservation ${reservationId}`);
  if (!Array.isArray(meta.legs)) return metadata;
  const legs = meta.legs.map((leg: unknown) => {
    if (!leg || typeof leg !== 'object') return leg;
    const copied: Record<string, unknown> = { ...leg };
    for (const key of ['dep_day_id', 'arr_day_id']) {
      if (copied[key] != null) copied[key] = dayMap.get(Number(copied[key])) ?? null;
    }
    return copied;
  });
  return encodeJson(RESERVATION_METADATA, { ...meta, legs });
}
