import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, restorePods, type Pod } from '../src';
import { enableMapsAndSets } from '../src/collections/react';
import { Satellite } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

// The switch is global and is never switched off: this file has a module registry of its own
enableMapsAndSets();

interface Crew {
  name: string;
}

/** A fresh `Map` for every test. */
function createCrew(): Map<string, Crew> {
  return new Map([
    ['a', { name: 'Ada' }],
    ['b', { name: 'Grace' }],
    ['c', { name: 'Hedy' }],
  ]);
}

function readTexts(container: HTMLElement): Array<string | null> {
  return Array.from(container.querySelectorAll('li')).map((item) => item.textContent);
}

/** Renders `crew$` with one `<li>` per entry and counts the renders of each row and of the parent. */
function renderCrew(crew$: Pod<Map<string, Crew>>) {
  const rowRenders: string[] = [];
  let parentRenders = 0;
  function Parent() {
    parentRenders += 1;
    return (
      <ul>
        <Satellite.Each pod={crew$}>
          {(member$, key) => {
            rowRenders.push(key);
            return <li>{`${key}=${member$.name.get()}`}</li>;
          }}
        </Satellite.Each>
      </ul>
    );
  }
  const screen = render(<Parent />);
  rowRenders.length = 0;
  return {
    ...screen,
    rowRenders,
    readParentRenders: () => parentRenders,
  };
}

describe('<Satellite.Each> over a Map', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  describe('what it shows', () => {
    it('renders one row per entry, in the Map’s order', () => {
      const crew$ = pod(createCrew());
      const { container } = renderCrew(crew$);

      expect(readTexts(container)).toEqual(['a=Ada', 'b=Grace', 'c=Hedy']);
    });

    it('gives each row the pod map$.get(key), and the key as it is', () => {
      const scores$ = pod(new Map<number, number>([[7, 70]]));
      const seen: Array<[unknown, unknown]> = [];
      render(
        <Satellite.Each pod={scores$}>
          {(score$, key) => {
            seen.push([score$, key]);
            return null;
          }}
        </Satellite.Each>,
      );

      expect(seen).toEqual([[scores$.get(7), 7]]);
      expect(seen[0]?.[0]).toBe(scores$.get(7));
    });

    it('gives a row of every falsy value', () => {
      const values$ = pod(
        new Map<string, unknown>([
          ['empty', ''],
          ['zero', 0],
          ['no', false],
          ['nothing', null],
        ]),
      );
      const { container } = render(
        <ul>
          <Satellite.Each pod={values$}>
            {(value$, key) => <li>{`${key}:${String(value$.get())}`}</li>}
          </Satellite.Each>
        </ul>,
      );

      expect(readTexts(container)).toEqual(['empty:', 'zero:0', 'no:false', 'nothing:null']);
    });

    it('gives the keys 1 and "1" a row each', () => {
      const values$ = pod(
        new Map<number | string, string>([
          [1, 'number'],
          ['1', 'string'],
        ]),
      );
      const { container } = render(
        <ul>
          <Satellite.Each pod={values$}>
            {(value$, key) => <li>{`${typeof key}:${value$.get()}`}</li>}
          </Satellite.Each>
        </ul>,
      );

      expect(readTexts(container)).toEqual(['number:number', 'string:string']);
    });

    it('gives every object key a row of its own, with a React key of its own', () => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const first = { id: 1 };
      const second = { id: 2 };
      const labels$ = pod(
        new Map([
          [first, 'first'],
          [second, 'second'],
        ]),
      );
      const { container } = render(
        <ul>
          <Satellite.Each pod={labels$}>
            {(label$, key) => <li>{`${key.id}:${label$.get()}`}</li>}
          </Satellite.Each>
        </ul>,
      );
      act(() => labels$.set({ id: 3 }, 'third'));

      expect(readTexts(container)).toEqual(['1:first', '2:second', '3:third']);
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
    });

    it('does not pass the key to a render function that declares only the entry’s pod', () => {
      const crew$ = pod(createCrew());
      const secondArguments: unknown[] = [];
      render(
        <Satellite.Each pod={crew$}>
          {function (member$: Pod<Crew>) {
            // eslint-disable-next-line prefer-rest-params
            secondArguments.push(arguments[1]);
            return member$.name.get();
          }}
        </Satellite.Each>,
      );

      expect(secondArguments).toEqual([-1, -1, -1]);
    });
  });

  describe('who renders', () => {
    it('renders only the row whose entry’s field was written, and never the parent', () => {
      const crew$ = pod(createCrew());
      const screen = renderCrew(crew$);

      act(() => crew$.get('b').name.set('Grace Hopper'));

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'b=Grace Hopper', 'c=Hedy']);
      expect(screen.rowRenders).toEqual(['b']);
      expect(screen.readParentRenders()).toBe(1);
    });

    it('renders only the row whose value was replaced', () => {
      const crew$ = pod(createCrew());
      const screen = renderCrew(crew$);

      act(() => crew$.set('c', { name: 'Hedy Lamarr' }));

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'b=Grace', 'c=Hedy Lamarr']);
      expect(screen.rowRenders).toEqual(['c']);
    });

    it('renders only the new row when a key is added', () => {
      const crew$ = pod(createCrew());
      const screen = renderCrew(crew$);

      act(() => crew$.set('d', { name: 'Katherine' }));

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'b=Grace', 'c=Hedy', 'd=Katherine']);
      expect(screen.rowRenders).toEqual(['d']);
      expect(screen.readParentRenders()).toBe(1);
    });

    it('takes a deleted key’s row away and renders no other', () => {
      const crew$ = pod(createCrew());
      const screen = renderCrew(crew$);

      act(() => crew$.delete('b'));

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'c=Hedy']);
      expect(screen.rowRenders).toEqual([]);
    });

    it('takes every row away on clear()', () => {
      const crew$ = pod(createCrew());
      const screen = renderCrew(crew$);

      act(() => crew$.clear());

      expect(readTexts(screen.container)).toEqual([]);
      act(() => crew$.set('e', { name: 'Margaret' }));
      expect(readTexts(screen.container)).toEqual(['e=Margaret']);
    });

    it('renders only the rows whose value changed when the whole Map is replaced', () => {
      const crew$ = pod(createCrew());
      const screen = renderCrew(crew$);
      const current = crew$.get();

      act(() =>
        crew$.set(
          new Map([
            ['a', current.get('a') as Crew],
            ['b', { name: 'Grace Hopper' }],
            ['c', current.get('c') as Crew],
          ]),
        ),
      );

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'b=Grace Hopper', 'c=Hedy']);
      expect(screen.rowRenders).toEqual(['b']);
      expect(screen.readParentRenders()).toBe(1);
    });

    it('follows a new Map in another order by moving rows, which render not at all', () => {
      const crew$ = pod(createCrew());
      const screen = renderCrew(crew$);
      const itemsBefore = Array.from(screen.container.querySelectorAll('li'));
      const current = crew$.get();

      act(() => crew$.set(new Map(['c', 'a', 'b'].map((key) => [key, current.get(key) as Crew]))));

      const itemsAfter = Array.from(screen.container.querySelectorAll('li'));
      expect(readTexts(screen.container)).toEqual(['c=Hedy', 'a=Ada', 'b=Grace']);
      expect(itemsAfter).toEqual([itemsBefore[2], itemsBefore[0], itemsBefore[1]]);
      expect(screen.rowRenders).toEqual([]);
    });
  });

  it('renders only the written row of a long Map, told from the commit', () => {
    const entries = new Map<string, Crew>();
    for (let index = 0; index < 600; index += 1) {
      entries.set(`k${index}`, { name: `crew ${index}` });
    }
    const crew$ = pod(entries);
    const screen = renderCrew(crew$);

    act(() => crew$.get('k300').name.set('Ada'));

    expect(readTexts(screen.container)[300]).toBe('k300=Ada');
    expect(screen.rowRenders).toEqual(['k300']);
    expect(screen.readParentRenders()).toBe(1);
  });

  describe('a row’s own state', () => {
    /** A row with local state: a row React mounts again shows `0` again. */
    function Counter({ label }: { label: string }) {
      const [clicks, setClicks] = React.useState(0);
      return (
        <li>
          <button onClick={() => setClicks((count) => count + 1)}>{label}</button>
          <span>{clicks}</span>
        </li>
      );
    }

    function readClicks(container: HTMLElement): Array<string | null | undefined> {
      return Array.from(container.querySelectorAll('li')).map(
        (item) =>
          `${item.querySelector('button')?.textContent}:${item.querySelector('span')?.textContent}`,
      );
    }

    it('is kept for as long as its key is in the Map, whatever else comes and goes', () => {
      const crew$ = pod(createCrew());
      const { container } = render(
        <ul>
          <Satellite.Each pod={crew$}>{(_member$, key) => <Counter label={key} />}</Satellite.Each>
        </ul>,
      );
      act(() => (container.querySelectorAll('button')[1] as HTMLButtonElement).click());

      act(() => crew$.delete('a'));
      act(() => crew$.set('z', { name: 'Zoe' }));
      act(() => crew$.get('b').name.set('Grace Hopper'));
      const current = crew$.get();
      act(() => crew$.set(new Map([...current].reverse())));

      expect(readClicks(container)).toEqual(['z:0', 'c:0', 'b:1']);
    });
  });
});
