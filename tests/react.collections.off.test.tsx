import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods } from '../src';
import { Satellite } from '../src/react';
import { act, cleanup, ErrorBoundary, render, silenceErrorReports } from './helpers/reactHarness';

/**
 * `<Satellite.Each>` over a Map or a Set before `enableMapsAndSets()` of
 * `rocket-state/collections/react` is called. This file never calls it: Vitest gives every
 * test file a module registry of its own, so the switch other files turn on is off here.
 */
// (The error of a `map$.set(key, value)` without the switch: the list borrows it, where a
// message of its own was 59 bytes in every app that shows a list)
const SWITCH_IS_OFF = 'Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod';

describe('<Satellite.Each> over a Map or a Set without the switch', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('says to call the switch for a Map', () => {
    const crew$ = pod(new Map([['a', 'Ada']]));
    let container: HTMLElement | undefined;
    silenceErrorReports(() => {
      container = render(
        <ErrorBoundary>
          <Satellite.Each pod={crew$}>{(name$) => name$.get()}</Satellite.Each>
        </ErrorBoundary>,
      ).container;
    });

    expect(container?.textContent).toBe(`Caught: ${SWITCH_IS_OFF}`);
  });

  it('says to call the switch for a Set that arrives in a pod that held null, at the list’s next render', () => {
    // (A list of rows sees no shape in anything but a list, so the Set's arrival alone
    // renders nothing: the list's rows are not to be changed for a mistake)
    const tags$ = pod<Set<string> | null>(null);
    const page = () => (
      <ErrorBoundary>
        <Satellite.Each pod={tags$}>{(tag$) => tag$.get()}</Satellite.Each>
      </ErrorBoundary>
    );
    const screen = render(page());
    act(() => tags$.set(new Set(['red'])));

    silenceErrorReports(() => screen.rerender(page()));

    expect(screen.container.textContent).toBe(`Caught: ${SWITCH_IS_OFF}`);
  });

  it('still shows nothing, and says nothing, for an empty list or none', () => {
    const empty$ = pod<string[]>([]);
    const none$ = pod<string[] | null>(null);
    const { container } = render(
      <>
        <Satellite.Each pod={empty$}>{(word$) => word$.get()}</Satellite.Each>
        <Satellite.Each pod={none$}>{(word$) => word$.get()}</Satellite.Each>
      </>,
    );

    expect(container.textContent).toBe('');
  });
});
