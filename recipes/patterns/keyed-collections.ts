/**
 * Records by id in a `Map`, the ids a user selected in a `Set`, and the records that are
 * selected, worked out from the two.
 *
 * The gap it fills: MobX's observable maps and Valtio's `proxyMap` / `proxySet` track each
 * key. A pod of a `Map` or a `Set` does too, once the app calls `enableMapsAndSets()`, with
 * the calls of a `Map` and a `Set`: `contacts$.get(id)` is the pod of one record, and
 * `selected$.has(id)` is followed per id. This puts together what a list with a selection
 * needs: a write per record, a toggle, the selected records, and a bulk delete that wakes
 * each reader once.
 */
import { launchPods, pod } from 'rocket-state';
import { enableMapsAndSets } from 'rocket-state/collections';

// #region snippet
// Once, where the app starts (from 'rocket-state/collections/react' when
// <Satellite.Each> lists a Map or a Set)
enableMapsAndSets();

export interface Contact {
  name: string;
  starred: boolean;
}

export const contacts$ = pod(new Map<string, Contact>(), { identify: 'Contacts' });
export const selected$ = pod(new Set<string>(), { identify: 'Selected' });

/**
 * The selected contacts, in the order they were selected. It reads the selection and the
 * entry of each selected id, so a change to a contact nobody selected leaves it as it is.
 */
export const selectedContacts$ = pod(() =>
  Array.from(selected$.get()).flatMap((id) => {
    const contact = contacts$.get(id).get();
    return contact === undefined ? [] : [contact];
  }),
);

export function saveContact(id: string, contact: Contact): void {
  contacts$.set(id, contact);
}

export function toggleSelected(id: string): void {
  if (selected$.has(id)) {
    selected$.delete(id);
    return;
  }
  selected$.add(id);
}

/** Deletes every selected contact and empties the selection, as one launch. */
export function deleteSelected(): void {
  launchPods(() => {
    for (const id of selected$.peek()) {
      contacts$.delete(id);
    }
    selected$.clear();
  });
}
// #endregion snippet
