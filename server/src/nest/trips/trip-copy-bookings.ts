import { ReservationDayPositions } from '../../db/entities/ReservationDayPositions.entity';
import { ReservationEndpoints } from '../../db/entities/ReservationEndpoints.entity';
import { RESERVATION_METADATA } from '../../db/json-columns';
import { decodeJson, encodeJson } from '../../utils/json-column';
import type { EntityManager } from '@mikro-orm/core';

/** Ids of the source trip's rows, mapped to the rows the copy got for them. */
type IdMap = ReadonlyMap<number, number>;

/**
 * A booking's metadata for the copy of its trip. A connection files each leg under
 * a day of the trip (`dep_day_id`/`arr_day_id`), so the copy's legs have to name the
 * copy's days: left as they were they pointed at the source trip, and the copy drew
 * the legs on no day at all. Metadata without such legs is handed back as stored.
 */
export function copiedBookingMetadata(metadata: string | null, reservationId: number, dayMap: IdMap): string | null {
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

/**
 * What hangs off the copied bookings in tables of their own: the airports, stations
 * and hand-over points with their local times, and where the traveller put the
 * booking among a day's stops. Without the first a copied flight had no route, no
 * line on the map and no times; without the second every booking went back to its
 * default place in the day.
 */
export async function copyBookingRoutes(
  em: EntityManager,
  trips: { source: number; copy: number },
  bookingMap: IdMap,
  dayMap: IdMap,
): Promise<void> {
  const endpoints = em.getRepository(ReservationEndpoints);
  for (const { id: _id, created_at: _created, ...endpoint } of await endpoints.listForTrip(trips.source)) {
    const reservation_id = bookingMap.get(endpoint.reservation_id);
    if (reservation_id) await endpoints.insertEndpoint({ ...endpoint, reservation_id });
  }
  const positions = em.getRepository(ReservationDayPositions);
  for (const slot of await positions.listForTrip(trips.source)) {
    const bookingId = bookingMap.get(slot.reservation_id);
    const dayId = dayMap.get(slot.day_id);
    if (bookingId && dayId) await positions.upsertScoped(trips.copy, bookingId, dayId, slot.position);
  }
}
