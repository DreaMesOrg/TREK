import type { ReservationDayPositionsRepository } from '../../db/repositories/ReservationDayPositions.repository';
import type { ReservationEndpointsRepository } from '../../db/repositories/ReservationEndpoints.repository';

/** The two trips of a copy, and the rows the copy got for the source's bookings and days, by source id. */
export interface BookingCopy {
  source: number;
  copy: number;
  bookings: ReadonlyMap<number, number>;
  days: ReadonlyMap<number, number>;
}

/**
 * What hangs off the bookings of a copied trip in tables of their own: the airports,
 * stations and hand-over points with their local times, and where the traveller put the
 * booking among a day's stops. Without the first a copied flight had no route, no line
 * on the map and no times; without the second every booking went back to its default
 * place in the day.
 */
export async function copyBookingRoutes(
  endpoints: ReservationEndpointsRepository,
  positions: ReservationDayPositionsRepository,
  { source, copy, bookings, days }: BookingCopy,
): Promise<void> {
  const stops = await endpoints.listForTrip(source);
  await Promise.all(
    stops.map(async ({ id: _id, created_at: _created, ...endpoint }) => {
      const reservation_id = bookings.get(endpoint.reservation_id);
      if (reservation_id) await endpoints.insertEndpoint({ ...endpoint, reservation_id });
    }),
  );
  const slots = await positions.listForTrip(source);
  await Promise.all(
    slots.map(async (slot) => {
      const bookingId = bookings.get(slot.reservation_id);
      const dayId = days.get(slot.day_id);
      if (bookingId && dayId) await positions.upsertScoped(copy, bookingId, dayId, slot.position);
    }),
  );
}
