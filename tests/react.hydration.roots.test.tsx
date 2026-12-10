import React, { StrictMode, Suspense, type ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, restorePods, type Pod } from '../src';
import { startHydration, usePod, usePodValue } from '../src/react';
import * as tracking from '../src/tracking';

/**
 * A page with more than one React root: islands, micro-frontends, a widget hydrated
 * later. Which state a root's HTML shows depends on when that HTML was made, which
 * nothing in the browser tells a library: HTML that came with the page shows the state
 * of the page's first hydration, HTML fetched later shows the state of when it was
 * fetched. So the second root is hydrated from the first root's record of the state
 * unless the app calls `startHydration()` right before it, and these tests hold both
 * halves of that rule, and what each costs.
 *
 * `hydrateRoot` and a `<Suspense>` boundary hydrated later exist from React 18 on.
 */
const canHydrateInParts =
  typeof (React as { startTransition?: unknown }).startTransition === 'function';
type AsyncAct = (work: () => Promise<void> | void) => Promise<void>;
type ClientEntry = typeof import('react-dom/client');
type Root = ReturnType<ClientEntry['hydrateRoot']>;

async function loadClient(): Promise<{ hydrateRoot: ClientEntry['hydrateRoot']; act: AsyncAct }> {
  // (Named in a variable: React 16 and 17 have no such file)
  const clientEntry = 'react-dom/client';
  const { hydrateRoot } = (await import(/* @vite-ignore */ clientEntry)) as ClientEntry;
  return { hydrateRoot, act: (React as unknown as { act: AsyncAct }).act };
}

async function collectGarbage(): Promise<void> {
  const { setFlagsFromString } = await import('node:v8');
  const { runInNewContext } = await import('node:vm');
  setFlagsFromString('--expose-gc');
  // (A target a `WeakRef` gave out stays alive until the task that asked is over)
  await new Promise((resolve) => setTimeout(resolve));
  (runInNewContext('gc') as () => void)();
}

/** What a root shows: a pod, and an input that stands for what the user typed. */
function Ticket({ ticket$ }: { ticket$: Pod<{ title: string }> }): ReactElement {
  return (
    <section>
      <output>{usePodValue(ticket$.title)}</output>
      <input defaultValue="Note from the server" />
    </section>
  );
}

/** Every root a test hydrated and has not unmounted: unmounted after it. */
const rootsOnScreen = new Set<{ unmount(): Promise<void> }>();

/**
 * A root on the page: its HTML (made now from `element`, unless given), and
 * `hydrate()`, which hydrates it the way a page does.
 */
function createRoot(element: ReactElement, html = renderToString(element)) {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  const recoverableErrors: unknown[] = [];
  const input = container.querySelector('input') as HTMLInputElement;
  input.value = 'Typed before hydration';
  let root: Root | undefined;
  const page = {
    recoverableErrors,
    text: () => container.querySelector('output')?.textContent,
    /** `true` when React kept the server's DOM, and with it what the user typed. */
    keptItsDom: () =>
      container.querySelector('input') === input && input.value === 'Typed before hydration',
    /** Calls `hydrateRoot()` for this root, inside an `act()` of the caller's. */
    hydrateWith(hydrateRoot: ClientEntry['hydrateRoot']): void {
      root = hydrateRoot(container, element, {
        onRecoverableError: (error) => recoverableErrors.push(error),
      });
      rootsOnScreen.add(page);
    },
    async hydrate(): Promise<void> {
      const { hydrateRoot, act } = await loadClient();
      await act(() => page.hydrateWith(hydrateRoot));
    },
    async unmount(): Promise<void> {
      rootsOnScreen.delete(page);
      const { act } = await loadClient();
      await act(() => root?.unmount());
    },
  };
  return page;
}

type FirstRootFate = 'is still on screen' | 'was unmounted' | 'was unmounted and collected';
const fates: FirstRootFate[] = [
  'is still on screen',
  'was unmounted',
  'was unmounted and collected',
];

/** Puts the first root in the state named, once the second root's pods are ready. */
async function leaveFirstRoot(first: ReturnType<typeof createRoot>, fate: FirstRootFate) {
  if (fate === 'is still on screen') {
    return;
  }
  await first.unmount();
  // (The record is let go of a microtask after the last hydrated component left)
  await Promise.resolve();
  expect(tracking.stateRecord).toBeInstanceOf(WeakRef);
  if (fate === 'was unmounted and collected') {
    await collectGarbage();
    expect(tracking.stateRecord?.deref()).toBeUndefined();
  }
}

afterEach(async () => {
  for (const root of rootsOnScreen) {
    await root.unmount();
  }
  vi.restoreAllMocks();
  restorePods();
  startHydration();
  document.body.innerHTML = '';
});

/** React reports a hydration mismatch on the console too, which these tests expect. */
function silenceMismatchReports(): void {
  vi.spyOn(console, 'error').mockImplementation(() => {});
}

describe('a second root whose HTML came with the page (an island hydrated later)', () => {
  /**
   * Both roots' HTML is made from the state of the page; the first root is hydrated,
   * and its live part writes the pod the second root shows before that one is hydrated.
   */
  async function hydrateIsland(fate: FirstRootFate, callsStartHydration: boolean) {
    const cart$ = pod({ title: 'Empty cart' });
    const first = createRoot(<Ticket ticket$={cart$} />);
    const second = createRoot(<Ticket ticket$={cart$} />);
    startHydration();
    await first.hydrate();
    const { act } = await loadClient();
    await act(() => cart$.title.set('Two items'));
    await leaveFirstRoot(first, fate);
    if (callsStartHydration) {
      startHydration();
    }
    await second.hydrate();
    return second;
  }

  for (const fate of ['is still on screen', 'was unmounted'] as const) {
    it.runIf(canHydrateInParts)(
      `keeps its DOM without startHydration() when the first root ${fate}, then shows the value of now`,
      async () => {
        const second = await hydrateIsland(fate, false);

        expect(second.recoverableErrors).toEqual([]);
        expect(second.keptItsDom()).toBe(true);
        expect(second.text()).toBe('Two items');
      },
    );
  }

  it.runIf(canHydrateInParts)(
    'is rendered anew by React when the first root was unmounted and its record collected',
    async () => {
      silenceMismatchReports();
      // (What the pods held when the page was hydrated is kept until memory is needed)
      const second = await hydrateIsland('was unmounted and collected', false);

      expect(second.recoverableErrors).not.toEqual([]);
      expect(second.keptItsDom()).toBe(false);
      expect(second.text()).toBe('Two items');
    },
  );

  for (const fate of fates) {
    it.runIf(canHydrateInParts)(
      `is rendered anew by React when startHydration() is called before it and the first root ${fate}`,
      async () => {
        silenceMismatchReports();
        // (The call says that its HTML shows what the pods hold now: this HTML does not)
        const second = await hydrateIsland(fate, true);

        expect(second.recoverableErrors).not.toEqual([]);
        expect(second.keptItsDom()).toBe(false);
        expect(second.text()).toBe('Two items');
      },
    );
  }
});

describe('a second root whose HTML was made after the page (fetched later)', () => {
  /**
   * The same calls into the library, in the same order, as an island hydrated later:
   * only the second root's HTML differs, made after the write from the values of now.
   */
  async function hydrateFetchedRoot(fate: FirstRootFate, callsStartHydration: boolean) {
    const cart$ = pod({ title: 'Empty cart' });
    const first = createRoot(<Ticket ticket$={cart$} />);
    startHydration();
    await first.hydrate();
    const { act } = await loadClient();
    await act(() => cart$.title.set('Two items'));
    const fetchedHtml = renderToString(<Ticket ticket$={pod({ title: 'Two items' })} />);
    const second = createRoot(<Ticket ticket$={cart$} />, fetchedHtml);
    await leaveFirstRoot(first, fate);
    if (callsStartHydration) {
      startHydration();
    }
    await second.hydrate();
    return second;
  }

  for (const fate of fates) {
    it.runIf(canHydrateInParts)(
      `keeps its DOM when startHydration() is called before it and the first root ${fate}`,
      async () => {
        const second = await hydrateFetchedRoot(fate, true);

        expect(second.recoverableErrors).toEqual([]);
        expect(second.keptItsDom()).toBe(true);
        expect(second.text()).toBe('Two items');
      },
    );
  }

  for (const fate of ['is still on screen', 'was unmounted'] as const) {
    it.runIf(canHydrateInParts)(
      `is hydrated from the first root's record without startHydration() when the first root ${fate}`,
      async () => {
        silenceMismatchReports();
        // (Nothing tells this HTML from a late part of the first root, which needs that record)
        const second = await hydrateFetchedRoot(fate, false);

        expect(second.recoverableErrors).not.toEqual([]);
        expect(second.keptItsDom()).toBe(false);
        expect(second.text()).toBe('Two items');
      },
    );
  }

  it.runIf(canHydrateInParts)(
    'keeps its DOM without startHydration() once the first root was unmounted and its record collected',
    async () => {
      const second = await hydrateFetchedRoot('was unmounted and collected', false);

      expect(second.recoverableErrors).toEqual([]);
      expect(second.keptItsDom()).toBe(true);
    },
  );
});

describe('a second root whose pod is made and filled after the first root was hydrated', () => {
  /** An island whose code arrives later: it makes its pod, fills it with its server data, and hydrates. */
  async function hydrateLateIsland(fate: FirstRootFate, callsStartHydration: boolean) {
    const header$ = pod({ title: 'Header' });
    const first = createRoot(<Ticket ticket$={header$} />);
    startHydration();
    await first.hydrate();
    await leaveFirstRoot(first, fate);
    const serverHtml = renderToString(<Ticket ticket$={pod({ title: 'From the server' })} />);
    const widget$ = pod({ title: 'Default' });
    widget$.title.set('From the server');
    const second = createRoot(<Ticket ticket$={widget$} />, serverHtml);
    if (callsStartHydration) {
      startHydration();
    }
    await second.hydrate();
    return second;
  }

  for (const fate of fates) {
    it.runIf(canHydrateInParts)(
      `keeps its DOM when startHydration() is called before it and the first root ${fate}`,
      async () => {
        const second = await hydrateLateIsland(fate, true);

        expect(second.recoverableErrors).toEqual([]);
        expect(second.keptItsDom()).toBe(true);
        expect(second.text()).toBe('From the server');
      },
    );
  }

  for (const fate of ['is still on screen', 'was unmounted'] as const) {
    it.runIf(canHydrateInParts)(
      `is hydrated from what the pod was made with, without startHydration(), when the first root ${fate}`,
      async () => {
        silenceMismatchReports();
        // (Its fill is a write since the record started, as a user's change would be)
        const second = await hydrateLateIsland(fate, false);

        expect(second.recoverableErrors).not.toEqual([]);
        expect(second.keptItsDom()).toBe(false);
        expect(second.text()).toBe('From the server');
      },
    );
  }

  it.runIf(canHydrateInParts)(
    'keeps its DOM without startHydration() once the first root was unmounted and its record collected',
    async () => {
      const second = await hydrateLateIsland('was unmounted and collected', false);

      expect(second.recoverableErrors).toEqual([]);
      expect(second.keptItsDom()).toBe(true);
    },
  );

  for (const fate of ['is still on screen', 'was unmounted'] as const) {
    it.runIf(canHydrateInParts)(
      `keeps its DOM without startHydration() when its first render makes the pod with usePod(), and the first root ${fate}`,
      async () => {
        const header$ = pod({ title: 'Header' });
        const first = createRoot(<Ticket ticket$={header$} />);
        startHydration();
        await first.hydrate();
        await leaveFirstRoot(first, fate);
        // (Made in the render that shows it, with the server's data: never written since)
        const Widget = ({ title }: { title: string }): ReactElement => (
          <Ticket ticket$={usePod({ title })} />
        );
        const second = createRoot(<Widget title="From the server" />);

        await second.hydrate();

        expect(second.recoverableErrors).toEqual([]);
        expect(second.keptItsDom()).toBe(true);
        expect(second.text()).toBe('From the server');
      },
    );
  }
});

describe("the first root's part that is hydrated late, beside a second root", () => {
  /**
   * The first root: a shell, hydrated at once, and a panel in `<Suspense>` that waits
   * for `finishLoading()`. Both show `queue$`.
   */
  function createStreamedRoot(queue$: Pod<{ title: string }>) {
    let isLoaded = true;
    let finish: () => void = () => {};
    const loading = new Promise<void>((resolve) => {
      finish = resolve;
    });
    function Panel(): ReactElement {
      if (!isLoaded) {
        throw loading;
      }
      return <Ticket ticket$={queue$} />;
    }
    const Shell = (): ReactElement => <p>{usePodValue(queue$.title)}</p>;
    const app = (
      <div>
        <Shell />
        <Suspense fallback={<p>loading</p>}>
          <Panel />
        </Suspense>
      </div>
    );
    const root = createRoot(app);
    return {
      root,
      async hydrateShell(): Promise<void> {
        isLoaded = false;
        await root.hydrate();
      },
      async finishLoading(): Promise<void> {
        const { act } = await loadClient();
        await act(async () => {
          isLoaded = true;
          finish();
          await loading;
        });
      },
    };
  }

  it.runIf(canHydrateInParts)(
    'keeps its DOM after a second root from the page was hydrated',
    async () => {
      const queue$ = pod({ title: 'Triage' });
      const streamed = createStreamedRoot(queue$);
      const island = createRoot(<Ticket ticket$={queue$} />);
      startHydration();
      await streamed.hydrateShell();
      const { act } = await loadClient();
      await act(() => queue$.title.set('Support'));
      await island.hydrate();

      await streamed.finishLoading();

      expect(island.recoverableErrors).toEqual([]);
      expect(streamed.root.recoverableErrors).toEqual([]);
      expect(streamed.root.keptItsDom()).toBe(true);
      expect(streamed.root.text()).toBe('Support');
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM after a second root with a pod of its own was hydrated after startHydration()',
    async () => {
      const queue$ = pod({ title: 'Triage' });
      const streamed = createStreamedRoot(queue$);
      startHydration();
      await streamed.hydrateShell();
      const widget$ = pod({ title: 'Widget' });
      const widget = createRoot(<Ticket ticket$={widget$} />);
      startHydration();
      await widget.hydrate();
      const { act } = await loadClient();
      await act(() => queue$.title.set('Support'));

      await streamed.finishLoading();

      expect(widget.recoverableErrors).toEqual([]);
      expect(streamed.root.recoverableErrors).toEqual([]);
      expect(streamed.root.keptItsDom()).toBe(true);
    },
  );

  it.runIf(canHydrateInParts)(
    'is hydrated from the latest startHydration(), so it is rendered anew when a pod it shows was written before that call',
    async () => {
      silenceMismatchReports();
      const queue$ = pod({ title: 'Triage' });
      const streamed = createStreamedRoot(queue$);
      startHydration();
      await streamed.hydrateShell();
      const { act } = await loadClient();
      await act(() => queue$.title.set('Support'));
      const fetched = createRoot(<Ticket ticket$={queue$} />);
      // (Each call starts over: nothing tells which root a part that is hydrated belongs to)
      startHydration();
      await fetched.hydrate();

      await streamed.finishLoading();

      expect(fetched.recoverableErrors).toEqual([]);
      expect(streamed.root.recoverableErrors).not.toEqual([]);
      expect(streamed.root.keptItsDom()).toBe(false);
      expect(streamed.root.text()).toBe('Support');
    },
  );
});

describe('two roots hydrated in the same task', () => {
  for (const callsStartHydration of [false, true]) {
    it.runIf(canHydrateInParts)(
      `keeps the DOM of both after a write ${callsStartHydration ? 'with' : 'without'} startHydration() first`,
      async () => {
        const cart$ = pod({ title: 'Empty cart' });
        const first = createRoot(<Ticket ticket$={cart$} />);
        const second = createRoot(<Ticket ticket$={cart$} />);
        if (callsStartHydration) {
          startHydration();
        }
        const { hydrateRoot, act } = await loadClient();
        await act(() => {
          first.hydrateWith(hydrateRoot);
          second.hydrateWith(hydrateRoot);
        });
        await act(() => cart$.title.set('Two items'));

        expect(first.recoverableErrors).toEqual([]);
        expect(second.recoverableErrors).toEqual([]);
        expect(first.keptItsDom() && second.keptItsDom()).toBe(true);
        expect([first.text(), second.text()]).toEqual(['Two items', 'Two items']);
      },
    );
  }
});

describe('a second root in <StrictMode>', () => {
  it.runIf(canHydrateInParts)(
    'keeps its DOM without startHydration() when its HTML came with the page',
    async () => {
      const cart$ = pod({ title: 'Empty cart' });
      const first = createRoot(
        <StrictMode>
          <Ticket ticket$={cart$} />
        </StrictMode>,
      );
      const second = createRoot(
        <StrictMode>
          <Ticket ticket$={cart$} />
        </StrictMode>,
      );
      startHydration();
      await first.hydrate();
      const { act } = await loadClient();
      await act(() => cart$.title.set('Two items'));
      await second.hydrate();

      expect(second.recoverableErrors).toEqual([]);
      expect(second.keptItsDom()).toBe(true);
      expect(second.text()).toBe('Two items');
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM with startHydration() when its pod was made and filled later',
    async () => {
      const header$ = pod({ title: 'Header' });
      const first = createRoot(<Ticket ticket$={header$} />);
      startHydration();
      await first.hydrate();
      const serverHtml = renderToString(
        <StrictMode>
          <Ticket ticket$={pod({ title: 'From the server' })} />
        </StrictMode>,
      );
      const widget$ = pod({ title: 'Default' });
      widget$.title.set('From the server');
      const second = createRoot(
        <StrictMode>
          <Ticket ticket$={widget$} />
        </StrictMode>,
        serverHtml,
      );
      startHydration();
      await second.hydrate();

      expect(second.recoverableErrors).toEqual([]);
      expect(second.keptItsDom()).toBe(true);
    },
  );
});

describe('a second root hydrated while a transition is pending in the first', () => {
  it.runIf(canHydrateInParts)(
    'keeps its DOM, and the first root commits the transition after',
    async () => {
      const cart$ = pod({ title: 'Empty cart' });
      let resolveDetails: () => void = () => {};
      const details = new Promise<void>((resolve) => {
        resolveDetails = resolve;
      });
      let isLoaded = false;
      let openDetails: () => void = () => {};
      function Details(): ReactElement {
        if (!isLoaded) {
          throw details;
        }
        return <em>details</em>;
      }
      function Shop(): ReactElement {
        const [isOpen, setIsOpen] = React.useState(false);
        const [isPending, startTransition] = React.useTransition();
        openDetails = () => startTransition(() => setIsOpen(true));
        return (
          <div>
            <Ticket ticket$={cart$} />
            <b>{isPending ? 'pending' : 'idle'}</b>
            <Suspense fallback={<i>loading</i>}>{isOpen ? <Details /> : null}</Suspense>
          </div>
        );
      }
      const first = createRoot(<Shop />);
      const second = createRoot(<Ticket ticket$={cart$} />);
      startHydration();
      await first.hydrate();
      const { act } = await loadClient();
      await act(() => {
        cart$.title.set('Two items');
        openDetails();
      });
      expect(document.body.textContent).toContain('pending');

      await second.hydrate();
      expect(second.recoverableErrors).toEqual([]);
      expect(second.keptItsDom()).toBe(true);
      expect(second.text()).toBe('Two items');

      await act(async () => {
        isLoaded = true;
        resolveDetails();
        await details;
      });
      expect(first.recoverableErrors).toEqual([]);
      expect(document.body.textContent).toContain('details');
      expect(document.body.textContent).toContain('idle');
    },
  );
});
