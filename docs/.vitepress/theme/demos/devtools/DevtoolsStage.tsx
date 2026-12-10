import React, { useCallback, useEffect, useRef, useState } from 'react';
import { liftoff, origin, pod, restorePods, satellite } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import { broadcast } from 'rocket-state/devtools';
import { Satellite, usePodValue } from 'rocket-state/react';
import type { DemoProps } from '../mount';
import type { Chapter } from '../syntax/chapters';
import { stayQuiet } from '../syntax/flash';
import { Part } from '../syntax/mission';
import { SyntaxStage, type StageReport } from '../syntax/SyntaxStage';

/**
 * The DevTools page's stage: a small cart whose pods, satellite, liftoff and request
 * carry labels, the lines that change it (and one that changes nothing: a broadcast),
 * and under the cart a recreation of the Redux DevTools inspector listing what the
 * library reports for each line.
 *
 * Nothing in the inspector is scripted text. The stage hands it the library's own
 * reports (the events the real bridge sends to the extension), and it builds their
 * action types and payloads by the bridge's rules, so it can only show what the
 * library really does. It is a recreation of the inspector's layout, not the
 * extension itself, and it leaves a real Redux DevTools extension untouched.
 */

interface CartItem {
  name: string;
  price: number;
}

const FUEL_CELL: CartItem = { name: 'Fuel cell', price: 40 };
const HEAT_SHIELD: CartItem = { name: 'Heat shield', price: 120 };

function createCartApp() {
  const cart$ = pod({ items: [] as CartItem[] }, { identify: 'Cart', restorable: false });
  const total$ = pod(() => cart$.items.get().reduce((sum, item) => sum + item.price, 0), {
    identify: 'Cart total',
  });
  const draft$ = pod('nothing yet', { identify: 'Draft', restorable: false });
  const shipping$ = pod<'standard' | 'free'>('standard', { identify: 'Shipping', restorable: false });
  const [stopSaving] = satellite(
    () => {
      const count = cart$.items.get().length;
      draft$.set(count === 0 ? 'nothing yet' : `${count} saved`);
    },
    { identify: 'Save draft' },
  );
  const [stopWaiting, waitAgain] = liftoff(
    () => total$.get() >= 150,
    () => shipping$.set('free'),
    { identify: 'Free shipping' },
  );
  const rates$ = asyncPod(
    (planet: string) =>
      new Promise<string>((resolve) => {
        setTimeout(() => resolve(`${planet}: 2 days`), 900);
      }),
    { identify: 'Shipping rates' },
  );

  return {
    cart$,
    total$,
    draft$,
    shipping$,
    rates$,
    /** Back to an empty cart, without showing it as a change. */
    reset() {
      stayQuiet();
      rates$.cancel();
      restorePods({ only: [rates$.state] });
      cart$.items.set([]);
      shipping$.set('standard');
      waitAgain();
    },
    dispose() {
      stopSaving();
      stopWaiting();
      rates$.cancel();
    },
  };
}

type CartApp = ReturnType<typeof createCartApp>;

function createChapter(app: CartApp): Chapter {
  return {
    id: 'devtools',
    title: 'Named changes',
    apis: ['identify', 'origin', 'broadcast'],
    point:
      'Each label is written once, where the thing is created. Run a line: the inspector lists what the library reported for it, who made the write, and what it woke.',
    parts: ['items', 'total', 'draft', 'shipping', 'rate'],
    autoplay: [
      { line: 9, wait: 1500 },
      { line: 10, wait: 2400 },
      { line: 11, wait: 2200 },
      { line: 12, wait: 2600 },
      { line: 13, wait: 3200 },
    ],
    lines: [
      { text: "const cart$ = pod({ items: [] }, { identify: 'Cart' });" },
      { text: "const total$ = pod(() => sum(cart$.items.get()), { identify: 'Cart total' });" },
      { text: '' },
      { text: "satellite(() => draft$.set(save(cart$.items.get())), { identify: 'Save draft' });" },
      { text: '' },
      { text: "liftoff(() => total$.get() >= 150, () => shipping$.set('free'), {" },
      { text: "  identify: 'Free shipping'," },
      { text: '});' },
      { text: '' },
      {
        text: "cart$.items.push(fuelCell, origin('AddButton'));",
        run: () => app.cart$.items.push(FUEL_CELL, origin('AddButton')),
      },
      {
        text: "cart$.items.push(heatShield, origin('AddButton')); // the total passes 150",
        run: () => app.cart$.items.push(HEAT_SHIELD, origin('AddButton')),
      },
      {
        text: "broadcast('checkout started', { total: total$.peek() }); // changes no state",
        run: () => broadcast('checkout started', { total: app.total$.peek() }),
      },
      {
        text: "rates$.fetch('Mars', origin('RateButton'));",
        run: () => void app.rates$.fetch('Mars', origin('RateButton')),
      },
      {
        text: "cart$.items.set([], origin('EmptyButton'));",
        run: () => app.cart$.items.set([], origin('EmptyButton')),
      },
    ],
  };
}

// --------------------------------------------------------------------- the cart

function Items({ app }: { app: CartApp }) {
  return (
    <Part id="items" label="Cart" className="dv-items">
      <Satellite>
        {() =>
          app.cart$.items.get().length === 0 ? (
            <span className="dv-empty">empty</span>
          ) : (
            <>
              {app.cart$.items.get().map((item, index) => (
                <span key={index} className="dv-item">
                  <b>{item.name}</b>
                  <small>${item.price}</small>
                </span>
              ))}
            </>
          )
        }
      </Satellite>
    </Part>
  );
}

function Total({ app }: { app: CartApp }) {
  const total = usePodValue(app.total$);
  return (
    <Part id="total" label="Total" className="dv-total">
      <span className="sx-big">
        <small>$</small>
        {total}
      </span>
    </Part>
  );
}

function Draft({ app }: { app: CartApp }) {
  const draft = usePodValue(app.draft$);
  return (
    <Part id="draft" label="Draft" className="dv-draft">
      <span className="dv-text">{draft}</span>
    </Part>
  );
}

function Shipping({ app }: { app: CartApp }) {
  const shipping = usePodValue(app.shipping$);
  return (
    <Part id="shipping" label="Shipping" className={`dv-shipping is-${shipping}`}>
      <span className="sx-chip">{shipping}</span>
    </Part>
  );
}

function Rate({ app }: { app: CartApp }) {
  const rate = usePodValue(app.rates$.data);
  const isLoading = usePodValue(app.rates$.isLoading);
  return (
    <Part id="rate" label="Rate" className="dv-rate">
      <span className="dv-text">{isLoading ? 'asking…' : (rate ?? 'not asked')}</span>
    </Part>
  );
}

const CartPanel = React.memo(function CartPanel({ app }: { app: CartApp }) {
  return (
    <div className="sx-mission dv-cart">
      <header className="sx-mission-head">
        <span className="sx-mission-title">
          <i />
          Checkout
        </span>
      </header>
      <div className="dv-grid">
        <Items app={app} />
        <Total app={app} />
        <Draft app={app} />
        <Shipping app={app} />
        <Rate app={app} />
      </div>
    </div>
  );
});

// ----------------------------------------------------------------- the inspector

interface ReportedAction {
  id: number;
  source: string;
  label: string;
  origin: string | undefined;
  payload: unknown;
  state: Record<string, unknown>;
}

const STATE_SOURCES = new Set([
  'pod',
  'computedPod',
  'usePod',
  'useSyncedPod',
  'reducerPod',
  'asyncPod',
  'useReducerPod',
  'useAsyncPod',
]);

/** The same payload rule as `src/devtools/reduxDevTools.ts`. */
function createPayload(event: StageReport): unknown {
  if (event.action !== undefined) {
    return event.action;
  }
  if (event.triggeredBy === undefined) {
    return undefined;
  }
  if (event.value === undefined || STATE_SOURCES.has(event.source)) {
    return { triggeredBy: event.triggeredBy };
  }
  return { value: event.value, triggeredBy: event.triggeredBy };
}

/** The action type as the bridge writes it: `pod/Cart [origin] AddButton`. */
function typeOf(action: ReportedAction): string {
  const name = `${action.source}/${action.label}`;
  return action.origin === undefined ? name : `${name} [origin] ${action.origin}`;
}

type InspectorTab = 'Action' | 'State' | 'Diff';
const TABS: InspectorTab[] = ['Action', 'State', 'Diff'];

function formatValue(value: unknown): string {
  return value === undefined ? 'undefined' : JSON.stringify(value, null, 2);
}

/** The top-level keys of the state tree that this action changed. */
function describeDiff(action: ReportedAction, previous: ReportedAction | undefined): string {
  const before = previous?.state ?? {};
  const changedKeys = Object.keys(action.state).filter((key) => action.state[key] !== before[key]);
  if (changedKeys.length === 0 && action.source === 'broadcast') {
    return '(a broadcast: it changes nothing in the state tree)';
  }
  if (changedKeys.length === 0) {
    return '(a reaction: it changed nothing in the state tree)';
  }
  return changedKeys
    .map((key) => `${key}\n- ${formatValue(before[key])}\n+ ${formatValue(action.state[key])}`)
    .join('\n\n');
}

function Inspector({ actions }: { actions: ReportedAction[] }) {
  const [selectedId, setSelectedId] = useState<number | undefined>(undefined);
  const [tab, setTab] = useState<InspectorTab>('Action');
  const listRef = useRef<HTMLDivElement | null>(null);
  const selectedIndex = actions.findIndex((action) => action.id === selectedId);
  // An action that was let go of (the list was emptied) is no longer followed
  const followsLatest = selectedIndex === -1;
  const shownIndex = followsLatest ? actions.length - 1 : selectedIndex;
  const shown = actions[shownIndex];

  useEffect(() => {
    const list = listRef.current;
    if (list !== null && followsLatest) {
      list.scrollTop = list.scrollHeight;
    }
  }, [actions.length, followsLatest]);

  let body =
    'Run a line. Every labelled pod, computed pod, reaction and request reports here, and every broadcast.';
  if (shown !== undefined && tab === 'Action') {
    body = formatValue({ type: typeOf(shown), payload: shown.payload });
  } else if (shown !== undefined && tab === 'State') {
    body = formatValue(shown.state);
  } else if (shown !== undefined) {
    body = describeDiff(shown, actions[shownIndex - 1]);
  }

  return (
    <div className="dv-inspector" aria-label="A recreation of the Redux DevTools inspector">
      <div className="dv-bar">
        <span className="dv-bar-title">Redux DevTools</span>
        <span className="dv-bar-instance">Rocket State</span>
        <button type="button" className="dv-follow" onClick={() => setSelectedId(undefined)}>
          {followsLatest ? 'Following the latest' : 'Follow the latest'}
        </button>
      </div>
      <div className="dv-panes">
        <div ref={listRef} className="dv-actions">
          {actions.length === 0 && <span className="dv-action is-empty">no action yet</span>}
          {actions.map((action) => (
            <button
              type="button"
              key={action.id}
              className={`dv-action ${action.id === shown?.id ? 'is-selected' : ''}`}
              onClick={() => setSelectedId(action.id)}
            >
              <span className="dv-action-type">
                <i>{action.source}/</i>
                {action.label}
              </span>
              {action.origin !== undefined && <span className="dv-origin">{action.origin}</span>}
            </button>
          ))}
        </div>
        <div className="dv-detail">
          <div className="dv-tabs">
            {TABS.map((name) => (
              <button
                type="button"
                key={name}
                className={name === tab ? 'is-selected' : ''}
                onClick={() => setTab(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <pre className="dv-body">{body}</pre>
        </div>
      </div>
    </div>
  );
}

export function DevtoolsStage(props: DemoProps) {
  const appRef = useRef<{ app: CartApp; chapters: Chapter[] } | null>(null);
  if (appRef.current === null) {
    const app = createCartApp();
    appRef.current = { app, chapters: [createChapter(app)] };
  }
  const { app, chapters } = appRef.current;

  const [actions, setActions] = useState<ReportedAction[]>([]);
  const stateTree = useRef<Record<string, unknown>>({});
  const nextId = useRef(1);
  const isResetting = useRef(false);
  const arriving = useRef<ReportedAction[]>([]);

  useEffect(() => () => app.dispose(), [app]);

  const onReport = useCallback((event: StageReport) => {
    if (isResetting.current) {
      return;
    }
    if (STATE_SOURCES.has(event.source)) {
      // A new tree object per change, as the bridge sends one with every action
      stateTree.current = { ...stateTree.current, [event.identify]: event.value };
    }
    arriving.current.push({
      id: nextId.current,
      source: event.source,
      label: event.identify,
      origin: event.origin,
      payload: createPayload(event),
      state: stateTree.current,
    });
    nextId.current += 1;
    if (arriving.current.length > 1) {
      return;
    }
    // The library reports while it works, sometimes in the middle of a React render:
    // the inspector is told a moment later, so it never updates React from inside one
    queueMicrotask(() => {
      const arrived = arriving.current;
      arriving.current = [];
      setActions((current) => [...current, ...arrived].slice(-40));
    });
  }, []);

  const prepare = useCallback(() => {
    // Putting the cart back is housekeeping: none of it is shown as a report
    isResetting.current = true;
    app.reset();
    isResetting.current = false;
    stateTree.current = {};
    arriving.current = [];
    setActions([]);
  }, [app]);

  return (
    <SyntaxStage
      {...props}
      chapters={chapters}
      isStacked
      fileName="checkout.ts"
      panel={
        <>
          <CartPanel app={app} />
          <Inspector actions={actions} />
        </>
      }
      prepare={prepare}
      onReport={onReport}
    />
  );
}
