import React, { useEffect, useRef, useState } from 'react';
import { liftoff, origin, pod, satellite } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import { Satellite, usePodValue } from 'rocket-state/react';
import { resolveInstrumentationEvent } from '@rocket-internal/devtools/resolveEvent';
import { setInstrumentationListener } from '@rocket-internal/instrumentation';

/**
 * A small cart on the left and, on the right, a recreation of the Redux DevTools
 * inspector that lists what Rocket State reports for it.
 *
 * Nothing here is scripted text. The panel listens to the library's own
 * instrumentation (the same events the real bridge sends to the extension) and
 * builds its action types and payloads with the same rules, so it can only show
 * what the library really does. It is a recreation of the inspector's layout, not
 * the extension itself, and it leaves a real Redux DevTools extension untouched.
 */

interface ReportedAction {
  id: number;
  type: string;
  payload: unknown;
  state: Record<string, unknown>;
  time: string;
}

type ReportListener = (action: ReportedAction) => void;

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
function createPayload(event: NonNullable<ReturnType<typeof resolveInstrumentationEvent>>): unknown {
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

// ---------------------------------------------------------------- the app

interface CartItem {
  name: string;
  price: number;
}

const CATALOGUE: CartItem[] = [
  { name: 'Fuel cell', price: 40 },
  { name: 'Heat shield', price: 120 },
  { name: 'Antenna', price: 25 },
  { name: 'Landing gear', price: 90 },
];

function createCartApp(report: ReportListener) {
  let stateTree: Record<string, unknown> = {};
  let nextActionId = 1;
  let unreportedActions: ReportedAction[] = [];
  // The library reports while it works, sometimes in the middle of a React render.
  // The panel is told a moment later, so it never updates React from inside a render.
  function reportSoon(action: ReportedAction): void {
    unreportedActions.push(action);
    if (unreportedActions.length > 1) {
      return;
    }
    queueMicrotask(() => {
      const actions = unreportedActions;
      unreportedActions = [];
      actions.forEach(report);
    });
  }
  setInstrumentationListener((...rawEvent) => {
    const event = resolveInstrumentationEvent(...rawEvent);
    if (event === undefined) {
      return;
    }
    if (STATE_SOURCES.has(event.source)) {
      stateTree = { ...stateTree, [event.identify]: event.value };
    }
    reportSoon({
      id: nextActionId++,
      // The same rule as the real bridge: a write that says where it came from shows it
      type:
        event.origin === undefined
          ? `${event.source}/${event.identify}`
          : `${event.source}/${event.identify} [origin] ${event.origin}`,
      payload: createPayload(event),
      state: stateTree,
      time: new Date().toLocaleTimeString([], { hour12: false }),
    });
  });

  const cart$ = pod({ items: [] as CartItem[], coupon: '' }, { identify: 'Cart', restorable: false });
  const total$ = pod(() => cart$.items.get().reduce((sum, item) => sum + item.price, 0), {
    identify: 'Cart total',
  });
  const [stopLogger] = satellite(() => void cart$.items.get().length, { identify: 'Save draft' });
  const [stopFreeShipping] = liftoff(
    () => total$.get() >= 150,
    () => {},
    { identify: 'Free shipping unlocked' },
  );
  const rates$ = asyncPod(
    (country: string) =>
      new Promise<string>((resolve) => {
        setTimeout(() => resolve(`${country}: 2 days`), 900);
      }),
    { identify: 'Shipping rates' },
  );

  return {
    cart$,
    total$,
    rates$,
    dispose() {
      stopLogger();
      stopFreeShipping();
      rates$.cancel();
      setInstrumentationListener(undefined);
    },
  };
}

type CartApp = ReturnType<typeof createCartApp>;

function CartPanel({ app }: { app: CartApp }) {
  const { cart$, total$, rates$ } = app;
  const itemCount = usePodValue(cart$.items.length);
  const isLoadingRates = usePodValue(rates$.isLoading);
  const nextItem = CATALOGUE[itemCount % CATALOGUE.length];
  return (
    <div className="dt-app">
      <div className="dt-app-title">Your cart</div>
      <ul className="dt-app-items">
        <Satellite>
          {() =>
            cart$.items.get().length === 0 ? (
              <li className="dt-app-empty">Empty. Add something.</li>
            ) : (
              <>
                {cart$.items.get().map((item, index) => (
                  <li key={index}>
                    <span>{item.name}</span>
                    <span>${item.price}</span>
                  </li>
                ))}
              </>
            )
          }
        </Satellite>
      </ul>
      <div className="dt-app-total">
        <span>Total</span>
        <span>
          $<Satellite identify="Total label">{total$}</Satellite>
        </span>
      </div>
      <div className="dt-app-rates">
        <Satellite>{() => rates$.data.get() ?? (isLoadingRates ? 'Asking…' : 'No rate yet')}</Satellite>
      </div>
      <div className="dt-app-buttons">
        <button type="button" onClick={() => cart$.items.push(nextItem, origin('AddButton'))}>
          Add {nextItem.name}
        </button>
        <button
          type="button"
          onClick={() => cart$.items.set([], origin('EmptyButton'))}
          disabled={itemCount === 0}
        >
          Empty
        </button>
        <button type="button" onClick={() => void rates$.fetch('Mars', origin('RateButton'))}>
          Get shipping rate
        </button>
        <button type="button" onClick={() => rates$.cancel()} disabled={!isLoadingRates}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------- the inspector

type InspectorTab = 'Action' | 'State' | 'Diff';

function formatValue(value: unknown): string {
  return value === undefined ? 'undefined' : JSON.stringify(value, null, 2);
}

/** The top-level keys of the state tree that this action changed. */
function describeDiff(action: ReportedAction, previous: ReportedAction | undefined): string {
  const before = previous?.state ?? {};
  const changedKeys = Object.keys(action.state).filter((key) => action.state[key] !== before[key]);
  if (changedKeys.length === 0) {
    return '(no change to the state tree: this action is a reaction)';
  }
  return changedKeys
    .map((key) => `${key}\n- ${formatValue(before[key])}\n+ ${formatValue(action.state[key])}`)
    .join('\n\n');
}

function Inspector({ actions }: { actions: ReportedAction[] }) {
  const [selectedId, setSelectedId] = useState<number | undefined>(undefined);
  const [tab, setTab] = useState<InspectorTab>('Action');
  const listRef = useRef<HTMLDivElement | null>(null);
  const followsLatest = selectedId === undefined;
  const selectedIndex = followsLatest
    ? actions.length - 1
    : actions.findIndex((action) => action.id === selectedId);
  const selected = actions[selectedIndex];

  useEffect(() => {
    const list = listRef.current;
    if (list !== null && followsLatest) {
      list.scrollTop = list.scrollHeight;
    }
  }, [actions.length, followsLatest]);

  let body = 'Use the cart. Every labelled pod, computed pod, satellite and request reports here.';
  if (selected !== undefined && tab === 'Action') {
    body = formatValue({ type: selected.type, payload: selected.payload });
  } else if (selected !== undefined && tab === 'State') {
    body = formatValue(selected.state);
  } else if (selected !== undefined) {
    body = describeDiff(selected, actions[selectedIndex - 1]);
  }

  return (
    <div className="dt-inspector" aria-label="A recreation of the Redux DevTools inspector">
      <div className="dt-bar">
        <span className="dt-dots" aria-hidden="true">
          <i /> <i /> <i />
        </span>
        <span>Inspector · Rocket State</span>
        <button type="button" className="dt-follow" onClick={() => setSelectedId(undefined)}>
          {followsLatest ? 'Following latest' : 'Follow latest'}
        </button>
      </div>
      <div className="dt-panes">
        <div ref={listRef} className="dt-actions">
          {actions.map((action) => (
            <button
              type="button"
              key={action.id}
              className={action.id === selected?.id ? 'dt-action is-selected' : 'dt-action'}
              onClick={() => setSelectedId(action.id)}
            >
              <span className="dt-action-type">{action.type}</span>
              <span className="dt-action-time">{action.time}</span>
            </button>
          ))}
        </div>
        <div className="dt-detail">
          <div className="dt-tabs">
            {(['Action', 'State', 'Diff'] as const).map((name) => (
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
          <pre className="dt-body">{body}</pre>
        </div>
      </div>
    </div>
  );
}

export function DevtoolsDemo(): React.ReactElement {
  const [actions, setActions] = useState<ReportedAction[]>([]);
  const [app, setApp] = useState<CartApp | undefined>(undefined);

  useEffect(() => {
    // Created in an effect, so the labelled pods exist exactly as long as the demo is mounted
    const cartApp = createCartApp((action) => {
      setActions((current) => [...current.slice(-59), action]);
    });
    setApp(cartApp);
    return () => {
      cartApp.dispose();
      setActions([]);
    };
  }, []);

  return (
    <div className="dt">
      {app === undefined ? <div className="dt-app" /> : <CartPanel app={app} />}
      <Inspector actions={actions} />
    </div>
  );
}
