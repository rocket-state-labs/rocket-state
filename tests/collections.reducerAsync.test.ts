import { describe, it, expect, afterEach } from 'vitest';
import { restorePods, satellite } from '../src';
import { asyncPod } from '../src/async';
import { enableMapsAndSets } from '../src/collections';
import { reducerPod } from '../src/reducer';

enableMapsAndSets();

interface Crew {
  name: string;
  shifts: number;
}

interface Roster {
  crew: Map<string, Crew>;
  onCall: Set<string>;
}

type RosterAction =
  | { type: 'rename'; key: string; name: string }
  | { type: 'renameAsCopies'; key: string; name: string }
  | { type: 'call'; key: string };

/** Returns unchanged records as they are, as Immer and Redux Toolkit do. */
function rosterReducer(state: Roster, action: RosterAction): Roster {
  switch (action.type) {
    case 'rename': {
      const member = state.crew.get(action.key) as Crew;
      const crew = new Map(state.crew).set(action.key, { ...member, name: action.name });
      return { ...state, crew };
    }
    case 'renameAsCopies': {
      // Every record copied, the one renamed and the ones that did not change
      const crew = new Map<string, Crew>();
      for (const [key, member] of state.crew) {
        crew.set(key, key === action.key ? { ...member, name: action.name } : { ...member });
      }
      return { ...state, crew };
    }
    case 'call':
      return { ...state, onCall: new Set(state.onCall).add(action.key) };
    default:
      return state;
  }
}

function createRoster() {
  return reducerPod(rosterReducer, {
    crew: new Map([
      ['ada', { name: 'Ada', shifts: 2 }],
      ['grace', { name: 'Grace', shifts: 3 }],
    ]),
    onCall: new Set<string>(),
  });
}

describe('a reducer pod whose state holds a Map or a Set (enableMapsAndSets)', () => {
  afterEach(() => {
    restorePods();
  });

  it('reads an entry through a read-only pod of it', () => {
    const roster$ = createRoster();

    expect(roster$.crew.get('ada').name.get()).toBe('Ada');
    expect(roster$.crew.size).toBe(2);
    expect(roster$.crew.has('grace')).toBe(true);
    expect(roster$.onCall.has('ada')).toBe(false);
  });

  it('has nothing to write an entry, a Map or a Set with', () => {
    const roster$ = createRoster();
    const crew = roster$.crew as unknown as Record<string, unknown>;
    const ada = roster$.crew.get('ada') as unknown as Record<string, unknown>;
    const onCall = roster$.onCall as unknown as Record<string, unknown>;

    expect(crew.set).toBeUndefined();
    expect(crew.delete).toBeUndefined();
    expect(crew.clear).toBeUndefined();
    expect(ada.set).toBeUndefined();
    expect(onCall.add).toBeUndefined();
    expect(() => {
      ada.name = 'Ada Lovelace';
    }).toThrow('Rocket State: this pod is read-only');
  });

  it('wakes the readers of the entry a dispatch changed, and of no other entry', () => {
    const roster$ = createRoster();
    const seen: string[] = [];
    satellite(() => {
      seen.push(`ada:${roster$.crew.get('ada').name.get()}`);
    });
    satellite(() => {
      seen.push(`grace:${roster$.crew.get('grace').name.get()}`);
    });

    roster$.dispatch((type) => ({ type: type.rename, key: 'ada', name: 'Ada Lovelace' }));

    expect(seen).toEqual(['ada:Ada', 'grace:Grace', 'ada:Ada Lovelace']);
  });

  it('wakes the reader of a record the reducer copied inside a Map, equal or not', () => {
    // (The structural diff matches a Map's entries with nothing in the state: a record
    // in a Map the reducer made is stored as a copy, so its readers are told, and a
    // reader of one of its fields only when that field changed)
    const roster$ = createRoster();
    const grace = roster$.crew.get('grace').get();
    const seen: string[] = [];
    satellite(() => {
      roster$.crew.get('grace').get();
      seen.push('grace');
    });
    satellite(() => {
      seen.push(`grace.name:${roster$.crew.get('grace').name.get()}`);
    });

    roster$.dispatch((type) => ({ type: type.renameAsCopies, key: 'ada', name: 'A' }));

    expect(roster$.crew.get('ada').name.get()).toBe('A');
    expect(roster$.crew.get('grace').get()).not.toBe(grace);
    expect(seen).toEqual(['grace', 'grace.name:Grace', 'grace']);
  });

  it('wakes a reader of has(key) of a Set when the key arrives, and of size when it changes', () => {
    const roster$ = createRoster();
    const seen: string[] = [];
    satellite(() => {
      seen.push(`ada:${roster$.onCall.has('ada')}`);
    });
    satellite(() => {
      seen.push(`size:${roster$.crew.size}`);
    });

    roster$.dispatch((type) => ({ type: type.call, key: 'ada' }));
    roster$.dispatch((type) => ({ type: type.rename, key: 'ada', name: 'A' }));

    expect(seen).toEqual(['ada:false', 'size:2', 'ada:true']);
  });
});

describe('an async pod whose data is a Map (enableMapsAndSets)', () => {
  afterEach(() => {
    restorePods();
  });

  function createPrices() {
    let answer = new Map([['bolts', 3]]);
    const prices$ = asyncPod(async (_region: string) => answer, { initialArgs: ['eu'] });
    return {
      prices$,
      answerNext(next: Map<string, number>) {
        answer = next;
      },
    };
  }

  it('reads an entry of the data through a read-only pod of it, once the data is there', async () => {
    const { prices$ } = createPrices();
    const bolts$ = prices$.data.get('bolts');
    expect(bolts$.get()).toBeUndefined();

    await prices$.refetch();

    expect(bolts$.get()).toBe(3);
    // (`data` may be `undefined`, so its types offer get(key) alone: its size is the Map's)
    expect((prices$.data as unknown as { size: number }).size).toBe(1);
    expect((prices$.data as unknown as Record<string, unknown>).set).toBeUndefined();
    expect((bolts$ as unknown as Record<string, unknown>).set).toBeUndefined();
  });

  it('wakes the reader of an entry when a request brings another value for it', async () => {
    const { prices$, answerNext } = createPrices();
    await prices$.refetch();
    const seen: unknown[] = [];
    satellite(() => {
      seen.push(prices$.data.get('bolts').get());
    });

    answerNext(
      new Map([
        ['bolts', 3],
        ['nuts', 1],
      ]),
    );
    await prices$.refetch();
    answerNext(new Map([['bolts', 4]]));
    await prices$.refetch();

    expect(seen).toEqual([3, 4]);
  });
});
