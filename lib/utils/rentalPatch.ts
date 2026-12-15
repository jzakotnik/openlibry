/**
 * Changes to the rental snapshot (/api/rental) returned by a rent or return
 * request, so the browser can update its copy without fetching the whole list.
 * Built on the server by lib/rentalSnapshot.ts with the same mappers as the
 * GET response.
 */
export type RentalPatch = {
  users: any[];
  books: any[];
  rentals: any[];
  removedRentalIds: number[];
};

export type RentalSnapshot = {
  users: any[];
  books: any[];
  rentals: any[];
};

function upsertById(list: any[], items: any[]): any[] {
  const byId = new Map<number, any>();
  for (const item of list) byId.set(item.id, item);
  // Map keeps the position of an existing key, so updated rows stay in place
  // and new rows are appended.
  for (const item of items) byId.set(item.id, item);
  return [...byId.values()];
}

export function applyRentalPatch(
  base: RentalSnapshot,
  patch: RentalPatch,
): RentalSnapshot {
  const removed = new Set(patch.removedRentalIds);
  return {
    ...base,
    users: upsertById(base.users, patch.users),
    books: upsertById(base.books, patch.books),
    rentals: upsertById(base.rentals, patch.rentals).filter(
      (r) => !removed.has(r.id),
    ),
  };
}
