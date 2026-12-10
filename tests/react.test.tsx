import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { pod, restorePods, type Pod } from '../src';
import * as reactEntryPoint from '../src/react';
import { Satellite, usePod, usePodValue, useSatellite, useSyncedPod } from '../src/react';
import * as usePodValueModule from '../src/react/usePodValue';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

/**
 * End-to-end specs for the `rocket-state/react` entry point, following the
 * React integration example of `tests/example-use.typecheck.tsx`.
 * Focused specs live in `react.usePodValue`, `react.satellite` and `react.hooks`.
 */
describe('rocket-state/react', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('exports usePodValue, usePod, useSyncedPod, useSatellite, Satellite and Satellite.Each', () => {
    expect(typeof usePodValue).toBe('function');
    expect(typeof usePod).toBe('function');
    expect(typeof useSyncedPod).toBe('function');
    expect(typeof useSatellite).toBe('function');
    expect(typeof Satellite).toBe('function');
    expect(typeof Satellite.Each).toBe('function');
  });

  it('exports nothing else from the entry point (the tracked-render hooks stay internal)', () => {
    expect(Object.keys(reactEntryPoint).sort()).toEqual([
      'Satellite',
      'startHydration',
      'useAsyncPod',
      'usePod',
      'usePodValue',
      'useReducerPod',
      'useRefPod',
      'useSatellite',
      'useSyncedPod',
    ]);
  });

  it('keeps useStoreValue private to its module, which exposes the tracked-render hooks only for <Satellite>', () => {
    expect(Object.keys(usePodValueModule).sort()).toEqual(['usePodValue', 'useTrackedRender']);
  });

  it('runs the component example: selectors, peek, comparators, a local pod and a satellite', () => {
    const renderCounts = { component: 0 };
    const observedDrafts: string[] = [];
    const receivedDrafts: Array<Pod<{ text: string }>> = [];
    const appState$ = pod({ selected: 1, theme: 'dark', count: 0 });
    function Component({ id }: { id: number }) {
      renderCounts.component += 1;
      const theme = usePodValue(appState$.theme);
      const isSelected = usePodValue(() => id === appState$.selected.get());
      const isSelectedAndTheme = usePodValue(() => ({
        isSelected: id === appState$.selected.get(),
        theme: appState$.theme.get(),
        count: appState$.count.peek(),
      }));
      const stableSelection = usePodValue(
        () => ({ isSelected: id === appState$.selected.get(), theme: appState$.theme.get() }),
        (next, previous) =>
          next.isSelected === previous.isSelected && next.theme === previous.theme,
      );
      const localDraft$ = usePod({ text: '' });
      receivedDrafts.push(localDraft$);
      useSatellite(() => {
        observedDrafts.push(localDraft$.text.get());
      });
      return (
        <div>
          {theme} {String(isSelected)} {isSelectedAndTheme.count} {stableSelection.theme}
        </div>
      );
    }
    const { container } = render(<Component id={2} />);
    expect(container.textContent).toBe('dark false 0 dark');
    const rendersAfterMount = renderCounts.component;

    // `count` is only ever peeked, so changing it alone does not re-render
    act(() => appState$.count.set(9));
    expect(renderCounts.component).toBe(rendersAfterMount);

    act(() => appState$.selected.set(2));
    expect(container.textContent).toBe('dark true 9 dark');

    act(() => receivedDrafts[0].text.set('Go for launch'));
    expect(observedDrafts).toEqual(['', 'Go for launch']);
  });

  it('runs the message feed example without ever re-rendering the feed component', () => {
    const renderCounts = { messageFeed: 0 };
    const messagesState$ = pod({
      messages: [{ id: 1, text: 'Launch sequence initiated' }],
      count: 1,
    });
    function MessageFeed({ localVar }: { localVar: string }) {
      renderCounts.messageFeed += 1;
      return (
        <div>
          <span>
            Total: <Satellite>{messagesState$.count}</Satellite>
          </span>
          <Satellite identify="Message Header">
            {() => <h3>{messagesState$.count.get()} active messages</h3>}
          </Satellite>
          <Satellite.Each pod={messagesState$.messages} keyExtractor={(message) => message.id}>
            {(message$) => (
              <div>
                <Satellite>{message$.text}</Satellite> {localVar}
              </div>
            )}
          </Satellite.Each>
        </div>
      );
    }
    const { container, unmount } = render(<MessageFeed localVar="(live)" />);
    expect(container.innerHTML).toBe(
      '<div><span>Total: 1</span><h3>1 active messages</h3>' +
        '<div>Launch sequence initiated (live)</div></div>',
    );

    act(() => {
      messagesState$.messages.push({ id: 2, text: 'Liftoff' });
      messagesState$.count.set(2);
    });
    act(() => messagesState$.messages[0].text.set('T-minus 10'));

    expect(container.innerHTML).toBe(
      '<div><span>Total: 2</span><h3>2 active messages</h3>' +
        '<div>T-minus 10 (live)</div><div>Liftoff (live)</div></div>',
    );
    expect(renderCounts.messageFeed).toBe(1);

    unmount();
    expect(countSubscribers(messagesState$.count)).toBe(0);
    expect(countSubscribers(messagesState$.messages)).toBe(0);
  });
});
