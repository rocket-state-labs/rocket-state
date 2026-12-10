import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods } from '../src';
import { enableMapsAndSets } from '../src/collections';
import { Satellite } from '../src/react';
import { cleanup, ErrorBoundary, render, silenceErrorReports } from './helpers/reactHarness';

/**
 * `<Satellite.Each>` over a Map or a Set in an app that called the switch of
 * `rocket-state/collections` and not the one of `rocket-state/collections/react`, which
 * has the rows. This file never imports the second: Vitest gives every test file a
 * module registry of its own.
 */
enableMapsAndSets();

const SUBCLASS_IS_ONE_VALUE =
  'Rocket State: an instance of a subclass of Map or Set is one value: read it with get() and replace it with set(value)';
const ROWS_ARE_ELSEWHERE =
  "Rocket State: import enableMapsAndSets from 'rocket-state/collections/react' to list a Map or a Set";

describe('<Satellite.Each> over a Map or a Set with the switch of rocket-state/collections alone', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('names the entry that has the rows, for a Map', () => {
    const crew$ = pod(new Map([['a', 'Ada']]));
    let container: HTMLElement | undefined;
    silenceErrorReports(() => {
      container = render(
        <ErrorBoundary>
          <Satellite.Each pod={crew$}>{(name$) => name$.get()}</Satellite.Each>
        </ErrorBoundary>,
      ).container;
    });

    expect(container?.textContent).toBe(`Caught: ${ROWS_ARE_ELSEWHERE}`);
  });

  it('names the entry that has the rows, for a Set', () => {
    const tags$ = pod(new Set(['red']));
    let container: HTMLElement | undefined;
    silenceErrorReports(() => {
      container = render(
        <ErrorBoundary>
          <Satellite.Each pod={tags$}>{(tag$) => tag$.get()}</Satellite.Each>
        </ErrorBoundary>,
      ).container;
    });

    expect(container?.textContent).toBe(`Caught: ${ROWS_ARE_ELSEWHERE}`);
  });

  it('names the entry that has the rows, for a computed Map', () => {
    const crew$ = pod(new Map([['a', 'Ada']]));
    const copy$ = pod(() => new Map(crew$.get()));
    let container: HTMLElement | undefined;
    silenceErrorReports(() => {
      container = render(
        <ErrorBoundary>
          <Satellite.Each pod={copy$}>{(name$) => name$.get()}</Satellite.Each>
        </ErrorBoundary>,
      ).container;
    });

    expect(container?.textContent).toBe(`Caught: ${ROWS_ARE_ELSEWHERE}`);
  });

  it('says that an instance of a subclass of Map is one value', () => {
    class Stock extends Map<string, number> {}
    const stock$ = pod(new Stock([['rope', 2]]));
    let container: HTMLElement | undefined;
    silenceErrorReports(() => {
      container = render(
        <ErrorBoundary>
          <Satellite.Each pod={stock$}>{(count$) => String(count$.get())}</Satellite.Each>
        </ErrorBoundary>,
      ).container;
    });

    expect(container?.textContent).toBe(`Caught: ${SUBCLASS_IS_ONE_VALUE}`);
  });

  it('still lists a list', () => {
    const words$ = pod(['rope', 'lamp']);
    const { container } = render(
      <ul>
        <Satellite.Each pod={words$}>{(word$) => <li>{word$.get()}</li>}</Satellite.Each>
      </ul>,
    );

    expect(container.textContent).toBe('ropelamp');
  });

  it('keeps the switch on when it is called a second time', () => {
    enableMapsAndSets();
    const crew$ = pod(new Map([['a', 'Ada']]));

    expect(crew$.get('a').get()).toBe('Ada');
  });
});
