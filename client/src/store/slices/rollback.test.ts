// FE-STORE-ROLLBACK-001 to 006
// A failed optimistic write takes back its own change only: what other travellers
// did while the request was running stays on the screen.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../tests/helpers/msw/server';
import type { Assignment, BudgetItem, DayNote, PackingItem, Reservation } from '../../types';
import { useTripStore } from '../tripStore';
import { putOrderBack, putRowBack } from './rollback';

const row = (id: number, extra: Record<string, unknown> = {}) => ({ id, ...extra });
const ids = (rows: { id: number }[] | undefined) => (rows ?? []).map((r) => r.id);

/** Refuses the request, once `meanwhile` has written what a socket event would have. */
function refuse(method: 'delete' | 'put', url: string, meanwhile: () => void) {
  server.use(
    http[method](url, () => {
      meanwhile();
      return HttpResponse.json({ error: 'Refused' }, { status: 403 });
    })
  );
}

describe('rollback helpers', () => {
  it('FE-STORE-ROLLBACK-001: a row goes back behind the neighbour it had, and only once', () => {
    const before = [row(1), row(2), row(3)];
    expect(ids(putRowBack([row(1), row(3), row(9)], before, 2))).toEqual([1, 2, 3, 9]);
    // Its neighbours are gone: first in the list, as it now would be.
    expect(ids(putRowBack([row(9)], before, 2))).toEqual([2, 9]);
    expect(ids(putRowBack(before, before, 2))).toEqual([1, 2, 3]);
    expect(ids(putRowBack([row(1)], before, 7))).toEqual([1]);
  });

  it('FE-STORE-ROLLBACK-002: the old order comes back over the rows as they are now', () => {
    const before = [
      row(1, { sort_order: 0, name: 'a' }),
      row(2, { sort_order: 1, name: 'b' }),
      row(3, { sort_order: 2 }),
    ];
    const now = [
      row(2, { sort_order: 0, name: 'renamed' }),
      row(1, { sort_order: 1, name: 'a' }),
      row(9, { sort_order: 5 }),
    ];
    expect(putOrderBack(now, before, 'sort_order')).toEqual([
      { id: 1, sort_order: 0, name: 'a' },
      { id: 2, sort_order: 1, name: 'renamed' },
      { id: 9, sort_order: 5 },
    ]);
  });
});

describe('a refused write keeps what arrived meanwhile', () => {
  it('FE-STORE-ROLLBACK-003: deleting an expense, a packing item or a day note', async () => {
    useTripStore.setState({
      budgetItems: [row(1), row(2)] as unknown as BudgetItem[],
      packingItems: [row(1), row(2)] as unknown as PackingItem[],
      dayNotes: { '7': [row(1), row(2)] as unknown as DayNote[], '8': [] },
    });
    const store = useTripStore;
    refuse('delete', '/api/trips/1/budget/1', () =>
      store.setState((s) => ({ budgetItems: [...s.budgetItems, row(9) as unknown as BudgetItem] }))
    );
    refuse('delete', '/api/trips/1/packing/1', () =>
      store.setState((s) => ({ packingItems: [...s.packingItems, row(9) as unknown as PackingItem] }))
    );
    refuse('delete', '/api/trips/1/days/7/notes/1', () =>
      store.setState((s) => ({ dayNotes: { ...s.dayNotes, '8': [row(9) as unknown as DayNote] } }))
    );

    await expect(store.getState().deleteBudgetItem(1, 1)).rejects.toThrow('Refused');
    await expect(store.getState().deletePackingItem(1, 1)).rejects.toThrow('Refused');
    await expect(store.getState().deleteDayNote(1, 7, 1)).rejects.toThrow('Refused');

    expect(ids(store.getState().budgetItems)).toEqual([1, 2, 9]);
    expect(ids(store.getState().packingItems)).toEqual([1, 2, 9]);
    expect(ids(store.getState().dayNotes['7'])).toEqual([1, 2]);
    expect(ids(store.getState().dayNotes['8'])).toEqual([9]);
  });

  it('FE-STORE-ROLLBACK-004: a booking status that did not stick, beside a booking that was just deleted', async () => {
    useTripStore.setState({ reservations: [row(1, { status: 'pending' }), row(2)] as unknown as Reservation[] });
    refuse('put', '/api/trips/1/reservations/1', () =>
      useTripStore.setState((s) => ({ reservations: s.reservations.filter((r) => r.id !== 2) }))
    );

    await expect(useTripStore.getState().toggleReservationStatus(1, 1)).rejects.toThrow('Refused');

    expect(useTripStore.getState().reservations).toEqual([{ id: 1, status: 'pending' }]);
  });

  it('FE-STORE-ROLLBACK-005: moving a stop puts it back and leaves the stop somebody added', async () => {
    const stop = (id: number, day_id: number, order_index: number) =>
      row(id, { day_id, order_index }) as unknown as Assignment;
    useTripStore.setState({ assignments: { '1': [stop(1, 1, 0), stop(2, 1, 1)], '2': [stop(3, 2, 0)] } });
    refuse('put', '/api/trips/1/assignments/1/move', () =>
      useTripStore.setState((s) => ({
        assignments: { ...s.assignments, '2': [...s.assignments['2'], stop(9, 2, 2)] },
      }))
    );

    await expect(useTripStore.getState().moveAssignment(1, 1, 1, 2, 0)).rejects.toThrow();

    const { assignments } = useTripStore.getState();
    expect(assignments['1']).toEqual([stop(1, 1, 0), stop(2, 1, 1)]);
    expect(assignments['2']).toEqual([stop(3, 2, 0), stop(9, 2, 2)]);
  });

  it('FE-STORE-ROLLBACK-006: reordering keeps a stop the new order does not name', async () => {
    const stop = (id: number, order_index: number) => row(id, { day_id: 1, order_index }) as unknown as Assignment;
    useTripStore.setState({ assignments: { '1': [stop(1, 0), stop(2, 1), stop(9, 2)] } });
    server.use(http.put('/api/trips/1/days/1/assignments/reorder', () => HttpResponse.json({ success: true })));

    await useTripStore.getState().reorderAssignments(1, 1, [2, 1]);
    expect(ids(useTripStore.getState().assignments['1'])).toEqual([2, 1, 9]);
  });
});
