import { afterEach, describe, expect, it, vi } from 'vitest';
import { restorePods, satellite } from 'rocket-state';
import {
  contacts$,
  deleteSelected,
  saveContact,
  selected$,
  selectedContacts$,
  toggleSelected,
} from './keyed-collections';

function addThree(): void {
  saveContact('ada', { name: 'Ada', starred: false });
  saveContact('grace', { name: 'Grace', starred: true });
  saveContact('hedy', { name: 'Hedy', starred: false });
}

describe('records by id in a Map, and a Set of the ids selected', () => {
  afterEach(() => {
    restorePods();
  });

  it('wakes the reader of one contact only when that contact changes', () => {
    addThree();
    const readAda = vi.fn(() => void contacts$.get('ada').name.get());
    const [stop] = satellite(readAda);

    contacts$.get('grace').starred.set(false);
    saveContact('linus', { name: 'Linus', starred: false });
    expect(readAda).toHaveBeenCalledTimes(1);

    contacts$.get('ada').name.set('Ada Lovelace');
    expect(readAda).toHaveBeenCalledTimes(2);
    stop();
  });

  it('wakes the reader of one id’s selection only when that id is toggled', () => {
    addThree();
    const isGraceSelected = vi.fn(() => void selected$.has('grace'));
    const [stop] = satellite(isGraceSelected);

    toggleSelected('ada');
    expect(isGraceSelected).toHaveBeenCalledTimes(1);

    toggleSelected('grace');
    toggleSelected('grace');
    expect(isGraceSelected).toHaveBeenCalledTimes(3);
    expect(selected$.has('grace')).toBe(false);
    stop();
  });

  it('works the selected contacts out in the order they were selected', () => {
    addThree();
    toggleSelected('hedy');
    toggleSelected('ada');

    expect(selectedContacts$.get().map((contact) => contact.name)).toEqual(['Hedy', 'Ada']);
  });

  it('works the selected contacts out again for a selected contact only', () => {
    addThree();
    toggleSelected('ada');
    const readSelected = vi.fn(() => void selectedContacts$.get());
    const [stop] = satellite(readSelected);

    contacts$.get('grace').name.set('Grace Hopper');
    expect(readSelected).toHaveBeenCalledTimes(1);

    contacts$.get('ada').starred.set(true);
    expect(readSelected).toHaveBeenCalledTimes(2);
    stop();
  });

  it('deletes the selected contacts and empties the selection in one launch', () => {
    addThree();
    toggleSelected('ada');
    toggleSelected('hedy');
    const readCount = vi.fn(() => void contacts$.size);
    const [stop] = satellite(readCount);

    deleteSelected();

    expect(readCount).toHaveBeenCalledTimes(2);
    expect(Array.from(contacts$.keys())).toEqual(['grace']);
    expect(selected$.size).toBe(0);
    expect(selectedContacts$.get()).toEqual([]);
    stop();
  });

  it('never changes a Map it handed out', () => {
    addThree();
    const before = contacts$.get();

    contacts$.delete('ada');

    expect(before.has('ada')).toBe(true);
    expect(contacts$.has('ada')).toBe(false);
  });

  it('holds ids named like the members of a Map or of every object', () => {
    for (const id of ['size', 'get', 'constructor', '__proto__']) {
      saveContact(id, { name: id, starred: false });
    }

    expect(contacts$.size).toBe(4);
    expect(contacts$.get('get').name.get()).toBe('get');
    expect(contacts$.get('__proto__').name.get()).toBe('__proto__');
  });
});
