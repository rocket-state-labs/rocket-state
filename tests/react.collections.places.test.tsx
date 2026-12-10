import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, type Pod, type ReadonlyPod } from '../src';
import { enableMapsAndSets as enableMapAndSetPods } from '../src/collections';
import { enableMapsAndSets } from '../src/collections/react';
import { Satellite } from '../src/react';
import { act, cleanup, ErrorBoundary, render, silenceErrorReports } from './helpers/reactHarness';

// The switch is global and is never switched off: this file has a module registry of its own
enableMapsAndSets();

interface Crew {
  name: string;
}

function readTexts(container: HTMLElement): Array<string | null> {
  return Array.from(container.querySelectorAll('li')).map((item) => item.textContent);
}

describe('<Satellite.Each> over a Map: where the Map is, and what a row reads', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  describe('a row that reads a pod outside its entry', () => {
    it('is woken by another pod', () => {
      const crew$ = pod(new Map([['a', { name: 'Ada' }]]));
      const suffix$ = pod('!');
      const { container } = render(
        <ul>
          <Satellite.Each pod={crew$}>
            {(member$) => <li>{member$.name.get() + suffix$.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => suffix$.set('?'));

      expect(readTexts(container)).toEqual(['Ada?']);
    });

    it('is woken by the Map’s size', () => {
      const crew$ = pod(new Map([['a', { name: 'Ada' }]]));
      const { container } = render(
        <ul>
          <Satellite.Each pod={crew$}>
            {(member$) => <li>{`${member$.name.get()} of ${crew$.size}`}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => crew$.set('b', { name: 'Grace' }));

      expect(readTexts(container)).toEqual(['Ada of 2', 'Grace of 2']);
    });

    it('is woken by another entry', () => {
      const crew$ = pod(
        new Map([
          ['a', { name: 'Ada' }],
          ['b', { name: 'Grace' }],
        ]),
      );
      const { container } = render(
        <ul>
          <Satellite.Each pod={crew$}>
            {(member$, key) => (
              <li>{key === 'a' ? `${member$.name.get()} > ${crew$.get('b').name.get()}` : key}</li>
            )}
          </Satellite.Each>
        </ul>,
      );

      act(() => crew$.get('b').name.set('Grace Hopper'));

      expect(readTexts(container)).toEqual(['Ada > Grace Hopper', 'b']);
    });

    it('is woken by a computed pod', () => {
      const crew$ = pod(new Map([['a', { name: 'Ada' }]]));
      const count$ = pod(1);
      const doubled$ = pod(() => count$.get() * 2);
      const { container } = render(
        <ul>
          <Satellite.Each pod={crew$}>
            {(member$) => <li>{`${member$.name.get()} ${doubled$.get()}`}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => count$.set(5));

      expect(readTexts(container)).toEqual(['Ada 10']);
    });

    it('is not woken by an outside pod once its key has left', () => {
      const crew$ = pod(
        new Map([
          ['a', { name: 'Ada' }],
          ['b', { name: 'Grace' }],
        ]),
      );
      const suffix$ = pod('!');
      const renderedKeys: string[] = [];
      const { container } = render(
        <ul>
          <Satellite.Each pod={crew$}>
            {(member$, key) => {
              renderedKeys.push(key);
              return <li>{`${member$.name.get()}${suffix$.get()}`}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      renderedKeys.length = 0;

      act(() => {
        suffix$.set('?');
        crew$.delete('b');
      });

      expect(readTexts(container)).toEqual(['Ada?']);
      expect(renderedKeys).toEqual(['a']);
    });
  });

  it('gives the rows of a read-only Map read-only entry pods', () => {
    const crew$ = pod(new Map([['a', { name: 'Ada' }]]));
    const setters: unknown[] = [];
    render(
      <Satellite.Each pod={crew$.readonly()}>
        {(member$) => {
          setters.push((member$ as unknown as { set?: unknown }).set);
          return member$.name.get();
        }}
      </Satellite.Each>,
    );

    expect(setters).toEqual([undefined]);
  });

  it('lists a Map inside a larger pod', () => {
    const store$ = pod({ title: 'Crew', users: new Map([['u1', { name: 'Ada' }]]) });
    const { container } = render(
      <ul>
        <Satellite.Each pod={store$.users}>
          {(user$, id) => <li>{`${id}=${user$.name.get()}`}</li>}
        </Satellite.Each>
      </ul>,
    );

    act(() => store$.users.set('u2', { name: 'Grace' }));
    act(() => store$.users.get('u1').name.set('Ada Lovelace'));
    act(() => store$.title.set('All crew'));

    expect(readTexts(container)).toEqual(['u1=Ada Lovelace', 'u2=Grace']);
  });

  it('lists a Map that is null at first and arrives later', () => {
    const crew$ = pod<Map<string, Crew> | null>(null);
    const { container } = render(
      <ul>
        <Satellite.Each pod={crew$}>
          {(member$, key) => <li>{`${key}=${member$.name.get()}`}</li>}
        </Satellite.Each>
      </ul>,
    );
    expect(readTexts(container)).toEqual([]);

    act(() => crew$.set(new Map([['a', { name: 'Ada' }]])));
    expect(readTexts(container)).toEqual(['a=Ada']);

    act(() => crew$.set('b', { name: 'Grace' }));
    expect(readTexts(container)).toEqual(['a=Ada', 'b=Grace']);
  });

  it('lists a Map whose first entry is written while it is null', () => {
    const crew$ = pod<Map<string, Crew> | null>(null);
    const { container } = render(
      <ul>
        <Satellite.Each pod={crew$}>
          {(member$, key) => <li>{`${key}=${member$.name.get()}`}</li>}
        </Satellite.Each>
      </ul>,
    );

    act(() => crew$.set('a', { name: 'Ada' }));

    expect(readTexts(container)).toEqual(['a=Ada']);
  });

  it('shows nothing while the Map is replaced by null, and its rows when it is back', () => {
    const crew$ = pod<Map<string, Crew> | null>(new Map([['a', { name: 'Ada' }]]));
    const { container } = render(
      <ul>
        <Satellite.Each pod={crew$}>
          {(member$, key) => <li>{`${key}=${member$.name.get()}`}</li>}
        </Satellite.Each>
      </ul>,
    );

    act(() => crew$.set(null));
    expect(readTexts(container)).toEqual([]);

    act(() => crew$.set(new Map([['b', { name: 'Grace' }]])));
    expect(readTexts(container)).toEqual(['b=Grace']);
  });

  it('hands a pod that holds null and then a list over to the list’s rows, and back', () => {
    const items$ = pod<Array<{ name: string }> | Map<string, Crew> | null>(null);
    const { container } = render(
      <ul>
        <Satellite.Each pod={items$ as unknown as Pod<Map<string, Crew> | null>}>
          {(item$) => <li>{item$.name.get()}</li>}
        </Satellite.Each>
      </ul>,
    );

    act(() => items$.set([{ name: 'first' }, { name: 'second' }]));
    expect(readTexts(container)).toEqual(['first', 'second']);

    act(() => items$.set(new Map([['a', { name: 'Ada' }]])));
    expect(readTexts(container)).toEqual(['Ada']);

    act(() => items$.set(null));
    act(() => items$.set([{ name: 'third' }]));
    expect(readTexts(container)).toEqual(['third']);
  });

  describe('an instance of a subclass of Map or Set, which is one value', () => {
    const SUBCLASS_IS_ONE_VALUE =
      'Rocket State: an instance of a subclass of Map or Set is one value: read it with get() and replace it with set(value)';

    /** Renders `pod$` in `<Satellite.Each>` inside an error boundary, and gives the text shown. */
    function showInList(pod$: ReadonlyPod<Map<string, number> | Set<string>>): string | null {
      let container: HTMLElement | undefined;
      silenceErrorReports(() => {
        container = render(
          <ErrorBoundary>
            <Satellite.Each pod={pod$ as ReadonlyPod<Map<string, number>>}>
              {(value$) => String(value$.get())}
            </Satellite.Each>
          </ErrorBoundary>,
        ).container;
      });
      return container?.textContent ?? null;
    }

    it('says so for a subclass of Map', () => {
      class Stock extends Map<string, number> {}

      expect(showInList(pod(new Stock([['rope', 2]])))).toBe(`Caught: ${SUBCLASS_IS_ONE_VALUE}`);
    });

    it('says so for a subclass of Set', () => {
      class Tags extends Set<string> {}

      expect(showInList(pod(new Tags(['red'])))).toBe(`Caught: ${SUBCLASS_IS_ONE_VALUE}`);
    });

    it('says so for a computed pod that holds one', () => {
      class Stock extends Map<string, number> {}
      const stock$ = pod((): Map<string, number> => new Stock([['rope', 2]]));

      expect(showInList(stock$)).toBe(`Caught: ${SUBCLASS_IS_ONE_VALUE}`);
    });
  });

  it('keeps its rows when the switch of rocket-state/collections is called afterwards', () => {
    enableMapAndSetPods();
    const crew$ = pod(new Map([['a', { name: 'Ada' }]]));
    const { container } = render(
      <ul>
        <Satellite.Each pod={crew$}>{(member$) => <li>{member$.name.get()}</li>}</Satellite.Each>
      </ul>,
    );

    expect(readTexts(container)).toEqual(['Ada']);
  });
});
