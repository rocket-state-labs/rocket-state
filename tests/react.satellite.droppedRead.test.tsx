import React, { StrictMode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods } from '../src';
import { Satellite } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

/**
 * A render that stops reading a pod leaves it attached until React commits that
 * render. When the pod changed in the very launch that caused the render, the
 * snapshot React reads right after the render must not count that change: the render
 * would take it, and the next change of a pod it does read would tell nobody.
 */
describe('a <Satellite> that stops reading a pod in the launch that changes that pod', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('keeps following the pod it reads instead', () => {
    const showsDraft$ = pod(true);
    const draft$ = pod('draft 1');
    const saved$ = pod('saved 1');
    const { container } = render(
      <p>
        <Satellite>{() => (showsDraft$.get() ? draft$.get() : saved$.get())}</Satellite>
      </p>,
    );

    act(() => {
      launchPods(() => {
        draft$.set('draft 2');
        showsDraft$.set(false);
      });
    });
    expect(container.textContent).toBe('saved 1');

    act(() => saved$.set('saved 2'));

    expect(container.textContent).toBe('saved 2');
  });

  it('renders once for that launch, and not at all for a later change of the pod it dropped', () => {
    const showsDraft$ = pod(true);
    const draft$ = pod('draft 1');
    const saved$ = pod('saved 1');
    let renderCount = 0;
    render(
      <p>
        <Satellite>
          {() => {
            renderCount += 1;
            return showsDraft$.get() ? draft$.get() : saved$.get();
          }}
        </Satellite>
      </p>,
    );
    const rendersAtMount = renderCount;

    act(() => {
      launchPods(() => {
        draft$.set('draft 2');
        showsDraft$.set(false);
      });
    });
    expect(renderCount).toBe(rendersAtMount + 1);

    act(() => draft$.set('draft 3'));

    expect(renderCount).toBe(rendersAtMount + 1);
    expect(countSubscribers(draft$)).toBe(0);
    expect(countSubscribers(saved$)).toBe(1);
  });

  it('keeps following through every switch back and forth', () => {
    const showsDraft$ = pod(true);
    const draft$ = pod(1);
    const saved$ = pod(100);
    const { container } = render(
      <p>
        <Satellite>{() => (showsDraft$.get() ? draft$.get() : saved$.get())}</Satellite>
      </p>,
    );

    for (let round = 0; round < 3; round += 1) {
      act(() => {
        launchPods(() => {
          draft$.set((count) => count + 1);
          showsDraft$.set(false);
        });
      });
      act(() => saved$.set((count) => count + 1));
      expect(container.textContent).toBe(String(saved$.peek()));

      act(() => {
        launchPods(() => {
          saved$.set((count) => count + 1);
          showsDraft$.set(true);
        });
      });
      act(() => draft$.set((count) => count + 1));
      expect(container.textContent).toBe(String(draft$.peek()));
    }
  });

  it('keeps following when the pod it stops reading is a computed pod', () => {
    const showsTotal$ = pod(true);
    const price$ = pod(10);
    const total$ = pod(() => price$.get() * 2);
    const note$ = pod('no total');
    const { container } = render(
      <p>
        <Satellite>{() => (showsTotal$.get() ? total$.get() : note$.get())}</Satellite>
      </p>,
    );

    act(() => {
      launchPods(() => {
        price$.set(20);
        showsTotal$.set(false);
      });
    });
    expect(container.textContent).toBe('no total');

    act(() => note$.set('still no total'));

    expect(container.textContent).toBe('still no total');
    expect(countSubscribers(total$)).toBe(0);
  });

  it('never meets the error of a computed pod it stopped reading', () => {
    const account$ = pod<{ name: string } | null>({ name: 'Ada' });
    const name$ = pod(() => {
      const account = account$.get();
      if (account === null) {
        throw new Error('no account');
      }
      return account.name;
    });
    const note$ = pod('signed out');
    const { container } = render(
      <p>
        <Satellite>{() => (account$.get() ? name$.get() : note$.get())}</Satellite>
      </p>,
    );

    act(() => account$.set(null));
    expect(container.textContent).toBe('signed out');

    act(() => note$.set('signed out, again'));

    expect(container.textContent).toBe('signed out, again');
  });

  it('keeps following in <StrictMode>', () => {
    const showsDraft$ = pod(true);
    const draft$ = pod('draft 1');
    const saved$ = pod('saved 1');
    const { container } = render(
      <StrictMode>
        <p>
          <Satellite>{() => (showsDraft$.get() ? draft$.get() : saved$.get())}</Satellite>
        </p>
      </StrictMode>,
    );

    act(() => {
      launchPods(() => {
        draft$.set('draft 2');
        showsDraft$.set(false);
      });
    });
    act(() => saved$.set('saved 2'));

    expect(container.textContent).toBe('saved 2');
  });

  it('keeps a row of <Satellite.Each> following the pod outside its item that it reads instead', () => {
    const rows$ = pod([{ id: 'first' }]);
    const showsDraft$ = pod(true);
    const draft$ = pod('draft 1');
    const saved$ = pod('saved 1');
    const { container } = render(
      <ul>
        <Satellite.Each pod={rows$} keyExtractor={(row) => row.id}>
          {(row$) => (
            <li>{`${row$.id.get()}: ${showsDraft$.get() ? draft$.get() : saved$.get()}`}</li>
          )}
        </Satellite.Each>
      </ul>,
    );

    act(() => {
      launchPods(() => {
        draft$.set('draft 2');
        showsDraft$.set(false);
      });
    });
    expect(container.textContent).toBe('first: saved 1');

    act(() => saved$.set('saved 2'));

    expect(container.textContent).toBe('first: saved 2');
  });
});
