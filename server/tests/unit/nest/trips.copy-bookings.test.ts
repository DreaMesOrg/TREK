/**
 * TripsService.copy keeps what the source trip says about its bookings, stops and
 * lists: routes and local times, the day each leg runs on, slots in the day,
 * how a leg is travelled, quantities, note colours, and stays without a place.
 *
 * Real in-memory SQLite over the container: the service comes out of
 * TripsModule, and the rows are seeded and read through the ORM factories.
 */
import { BudgetItems } from '../../../src/db/entities/BudgetItems.entity';
import { DayAccommodations } from '../../../src/db/entities/DayAccommodations.entity';
import { DayAssignments } from '../../../src/db/entities/DayAssignments.entity';
import { DayNotes } from '../../../src/db/entities/DayNotes.entity';
import { Days } from '../../../src/db/entities/Days.entity';
import { PackingItems } from '../../../src/db/entities/PackingItems.entity';
import { Places } from '../../../src/db/entities/Places.entity';
import { ReservationDayPositions } from '../../../src/db/entities/ReservationDayPositions.entity';
import { ReservationEndpoints } from '../../../src/db/entities/ReservationEndpoints.entity';
import { Reservations } from '../../../src/db/entities/Reservations.entity';
import { TripsModule } from '../../../src/nest/trips/trips.module';
import { TripsService } from '../../../src/nest/trips/trips.service';
import { createSnapshotTestDb } from '../../helpers/db-mock';
import { makePlace } from '../../helpers/factories/places';
import { findRow, findRows, insertRow, updateRows } from '../../helpers/factories/rows';
import { makeTrip, readTripDays } from '../../helpers/factories/trips';
import { makeUser } from '../../helpers/factories/users';
import { createTestModule, type TestModule } from '../../helpers/test-module';
import { MikroORM } from '@mikro-orm/core';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const db = createSnapshotTestDb();
let t: TestModule;
let svc: TripsService;
const orm = () => t.get(MikroORM);

beforeAll(async () => {
  t = await createTestModule({ db, imports: [TripsModule] });
  svc = t.get(TripsService);
});

afterAll(async () => {
  await t.close();
  db.close();
});

async function twoDayTrip() {
  const { user } = await makeUser(orm());
  const trip = await makeTrip(orm(), user.id, { start_date: '2025-07-01', end_date: '2025-07-02' });
  const [first, second] = await readTripDays(orm(), trip.id);
  return { user, trip, first, second };
}

describe('copy: bookings', () => {
  it('TRIP-SVC-096: a copied flight keeps its airports and local times, and its slot in the day', async () => {
    const { user, trip, first } = await twoDayTrip();
    const flight = await insertRow(orm(), Reservations, {
      trip: trip.id,
      day: first.id,
      title: 'LH 506',
      type: 'flight',
    });
    const airports = [
      { role: 'from', sequence: 0, name: 'Frankfurt', code: 'FRA', lat: 50.03, lng: 8.57, timezone: 'Europe/Berlin' },
      { role: 'to', sequence: 1, name: 'Tokyo', code: 'HND', lat: 35.55, lng: 139.78, timezone: 'Asia/Tokyo' },
    ].map((a, i) => ({ ...a, local_date: `2025-07-0${i + 1}`, local_time: `1${i}:30` }));
    for (const airport of airports) await insertRow(orm(), ReservationEndpoints, { reservation: flight, ...airport });
    await insertRow(orm(), ReservationDayPositions, { reservation: flight, day: first.id, position: 2.5 });

    const copyId = await svc.copy(trip.id, user.id, 'Again');

    const copied = await findRow(orm(), Reservations, { trip: copyId, title: 'LH 506' });
    const route = await findRows(orm(), ReservationEndpoints, { reservation: copied?.id }, { sequence: 'asc' });
    expect(route).toMatchObject(airports);
    const [copyDay] = await readTripDays(orm(), copyId);
    const slots = await findRows(orm(), ReservationDayPositions, { reservation: copied?.id });
    expect(slots).toMatchObject([{ day_id: copyDay.id, position: 2.5 }]);
    // The source keeps its own.
    expect(await findRows(orm(), ReservationEndpoints, { reservation: flight })).toHaveLength(2);
  });

  it("TRIP-SVC-097: the legs of a copied connection run on the copy's days, not the source's", async () => {
    const { user, trip, first, second } = await twoDayTrip();
    const legs = [
      { from: 'FRA', to: 'BER', dep_day_id: first.id, arr_day_id: first.id, dep_time: '09:00' },
      { from: 'BER', to: 'HND', dep_day_id: first.id, arr_day_id: second.id, dep_time: '12:00' },
    ];
    await insertRow(orm(), Reservations, {
      trip: trip.id,
      title: 'Connection',
      type: 'flight',
      metadata: JSON.stringify({ airline: 'LH', legs }),
    });

    const copyId = await svc.copy(trip.id, user.id, 'Again');

    const [day1, day2] = await readTripDays(orm(), copyId);
    const copied = await findRow(orm(), Reservations, { trip: copyId, title: 'Connection' });
    expect(JSON.parse(copied?.metadata ?? '{}')).toEqual({
      airline: 'LH',
      legs: [
        { ...legs[0], dep_day_id: day1.id, arr_day_id: day1.id },
        { ...legs[1], dep_day_id: day1.id, arr_day_id: day2.id },
      ],
    });
  });

  it('TRIP-SVC-098: a stay whose place was deleted is still a booked night of the copy, with its booking on it', async () => {
    const { user, trip, first, second } = await twoDayTrip();
    const stay = await insertRow(orm(), DayAccommodations, {
      trip: trip.id,
      startDay: first.id,
      endDay: second.id,
      check_in: '15:00',
    });
    await insertRow(orm(), Reservations, {
      trip: trip.id,
      title: 'Hotel',
      type: 'hotel',
      accommodation_id: String(stay),
    });

    const copyId = await svc.copy(trip.id, user.id, 'Again');

    const copied = await findRow(orm(), DayAccommodations, { trip: copyId });
    expect(copied).toMatchObject({ place_id: null, check_in: '15:00' });
    const booking = await findRow(orm(), Reservations, { trip: copyId, title: 'Hotel' });
    expect(Number(booking?.accommodation_id)).toBe(copied?.id);
  });
});

describe('copy: what the days, stops and lists say', () => {
  it('TRIP-SVC-099: travel modes, a stop kept off the route, quantities, colours and contacts come along', async () => {
    const { user, trip, first } = await twoDayTrip();
    await updateRows(orm(), Days, { id: first.id }, { default_transport_mode: 'cycling' });
    const contact = { email: 'desk@example.test', opening_hours: '{"mon":"9-17"}', source: 'osm' };
    const place = await makePlace(orm(), trip.id, { name: 'Museum' });
    await updateRows(orm(), Places, { id: place.id }, contact);
    const travel = { leg_transport_mode: 'walking', incoming_leg_transport_mode: 'transit', route_excluded: 1 };
    await insertRow(orm(), DayAssignments, { day: first.id, place: place.id, order_index: 0, ...travel });
    await insertRow(orm(), DayNotes, { day: first.id, trip: trip.id, text: 'Cash only', color: '#f97316' });
    await insertRow(orm(), PackingItems, { trip: trip.id, name: 'Socks', quantity: 3, sort_order: 0 });
    await insertRow(orm(), BudgetItems, {
      trip: trip.id,
      place: place.id,
      category: 'activities',
      name: 'Ticket',
      total_price: 18,
      exchange_rate: 1,
    });

    const copyId = await svc.copy(trip.id, user.id, 'Again');

    const [day] = await readTripDays(orm(), copyId);
    const museum = await findRow(orm(), Places, { trip: copyId, name: 'Museum' });
    expect(museum).toMatchObject(contact);
    expect(await findRow(orm(), Days, { id: day.id })).toMatchObject({ default_transport_mode: 'cycling' });
    expect(await findRow(orm(), DayAssignments, { place: museum?.id })).toMatchObject(travel);
    expect(await findRow(orm(), DayNotes, { trip: copyId })).toMatchObject({ color: '#f97316' });
    expect(await findRow(orm(), PackingItems, { trip: copyId })).toMatchObject({ quantity: 3, checked: 0 });
    expect(await findRow(orm(), BudgetItems, { trip: copyId })).toMatchObject({ place_id: museum?.id });
  });
});
