import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useReducer } from '../src/adapters/react';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { act, cleanup, ErrorBoundary, render, silenceErrorReports } from './helpers/reactHarness';

interface Cart {
  items: string[];
}

type CartAction = { type: 'add'; item: string } | { type: 'clear' } | { type: 'keep' };

function cartReducer(cart: Cart, action: CartAction): Cart {
  switch (action.type) {
    case 'add':
      return { items: [...cart.items, action.item] };
    case 'clear':
      return { items: [] };
    default:
      return cart;
  }
}

/** Hands a test the `dispatch` a component rendered with, to call from outside it. */
const dispatchers = { cart: (_action: CartAction) => {} };

function CartView(props: { identify?: string }) {
  const options = props.identify === undefined ? undefined : { identify: props.identify };
  const [cart, dispatch] = useReducer(cartReducer, { items: [] }, options);
  dispatchers.cart = dispatch;
  return <p>{cart.items.join()}</p>;
}

const ADD_TEA: CartAction = { type: 'add', item: 'tea' };
const ADD_MILK: CartAction = { type: 'add', item: 'milk' };

afterEach(async () => {
  cleanup();
  // (An unmounted hook ends its report once the turn is over)
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('useReducer with a label', () => {
  it('reports the state when the component mounts, with no action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(<CartView identify="Cart" />);
    await untilSent();

    expect(eventTypes(requests)).toEqual(['useReducer/Cart']);
    expect(sentEvents(requests)[0]).toMatchObject({ value: { items: [] } });
    expect(sentEvents(requests)[0].action).toBeUndefined();
  });

  it('reports every change with the action that was dispatched', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(<CartView identify="Cart" />);
    act(() => dispatchers.cart(ADD_TEA));
    act(() => dispatchers.cart({ type: 'clear' }));
    await untilSent();

    expect(sentEvents(requests).map(({ value, action }) => ({ value, action }))).toEqual([
      { value: { items: [] }, action: undefined },
      { value: { items: ['tea'] }, action: ADD_TEA },
      { value: { items: [] }, action: { type: 'clear' } },
    ]);
  });

  it('reports dispatches React applied in one render once, with every action in order', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = render(<CartView identify="Cart" />);
    act(() => {
      dispatchers.cart(ADD_TEA);
      dispatchers.cart(ADD_MILK);
      dispatchers.cart({ type: 'clear' });
      dispatchers.cart(ADD_TEA);
    });
    await untilSent();

    expect(container.textContent).toBe('tea');
    expect(sentEvents(requests)[1]).toMatchObject({
      value: { items: ['tea'] },
      action: { batched: [ADD_TEA, ADD_MILK, { type: 'clear' }, ADD_TEA] },
    });
    expect(sentEvents(requests)).toHaveLength(2);
  });

  it('leaves out of the batch an action that changed nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(<CartView identify="Cart" />);
    act(() => {
      dispatchers.cart({ type: 'keep' });
      dispatchers.cart(ADD_TEA);
      dispatchers.cart({ type: 'keep' });
    });
    await untilSent();

    expect(sentEvents(requests)[1].action).toEqual(ADD_TEA);
  });

  it('reports nothing for an action that changed nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(<CartView identify="Cart" />);
    act(() => dispatchers.cart({ type: 'keep' }));
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('lists every action of a batch whose state is a number', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let dispatch: (step: number) => void = () => {};
    function Counter() {
      const [count, dispatchStep] = useReducer((total: number, step: number) => total + step, 0, {
        identify: 'Count',
      });
      dispatch = dispatchStep;
      return <b>{count}</b>;
    }
    render(<Counter />);
    act(() => {
      dispatch(1);
      dispatch(1);
    });
    await untilSent();

    expect(sentEvents(requests)[1]).toMatchObject({ value: 2, action: { batched: [1, 1] } });
  });

  it('reports the action of a reducer written inline, a new function on every render', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let dispatch: (action: CartAction) => void = () => {};
    function InlineCart() {
      const [cart, dispatchAction] = useReducer(
        (state: Cart, action: CartAction) => cartReducer(state, action),
        { items: [] },
        { identify: 'Cart' },
      );
      dispatch = dispatchAction;
      return <p>{cart.items.join()}</p>;
    }
    render(<InlineCart />);
    act(() => dispatch(ADD_TEA));
    act(() => dispatch(ADD_MILK));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.action)).toEqual([
      undefined,
      ADD_TEA,
      ADD_MILK,
    ]);
  });

  it('reports a reducer that takes no action, with none', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let toggle: () => void = () => {};
    function Switch() {
      const [isOn, dispatchToggle] = useReducer((on: boolean) => !on, false, {
        identify: 'Switch',
      });
      toggle = dispatchToggle;
      return <b>{String(isOn)}</b>;
    }
    render(<Switch />);
    act(() => toggle());
    await untilSent();

    expect(sentEvents(requests).map(({ value, action }) => ({ value, action }))).toEqual([
      { value: false, action: undefined },
      { value: true, action: undefined },
    ]);
  });

  it('tells a session that starts later what the last commit shows, and then the actions', async () => {
    const requests = captureRequests();
    render(<CartView identify="Cart" />);
    act(() => dispatchers.cart(ADD_TEA));
    rocketStateMcp.enable();
    act(() => dispatchers.cart(ADD_MILK));
    await untilSent();

    expect(sentEvents(requests).map(({ value, action }) => ({ value, action }))).toEqual([
      { value: { items: ['tea'] }, action: undefined },
      { value: { items: ['tea', 'milk'] }, action: ADD_MILK },
    ]);
  });

  it('leaves the reducer working as before, and sends nothing, while no session is on', async () => {
    const requests = captureRequests();
    const { container } = render(<CartView identify="Cart" />);
    act(() => dispatchers.cart(ADD_TEA));
    await untilSent();

    expect(container.textContent).toBe('tea');
    expect(requests).toHaveLength(0);
  });

  it('reports the mount once and each action once in StrictMode', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(
      <React.StrictMode>
        <CartView identify="Cart" />
      </React.StrictMode>,
    );
    act(() => dispatchers.cart(ADD_TEA));
    act(() => {
      dispatchers.cart(ADD_MILK);
      dispatchers.cart({ type: 'clear' });
    });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.action)).toEqual([
      undefined,
      ADD_TEA,
      { batched: [ADD_MILK, { type: 'clear' }] },
    ]);
  });
});

describe('useReducer with an init function', () => {
  it('calls init once and reports what it made, the label coming fourth', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const init = vi.fn((names: string[]) => ({ items: names }));
    let dispatch: (action: CartAction) => void = () => {};
    function InitCart() {
      const [cart, dispatchAction] = useReducer(cartReducer, ['tea'], init, { identify: 'Cart' });
      dispatch = dispatchAction;
      return <p>{cart.items.join()}</p>;
    }
    render(<InitCart />);
    act(() => dispatch(ADD_MILK));
    await untilSent();

    expect(init).toHaveBeenCalledTimes(1);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: ['tea'] },
      { items: ['tea', 'milk'] },
    ]);
  });

  it('finds the label after an init of undefined', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let dispatch: (action: CartAction) => void = () => {};
    function UndefinedInit() {
      const [cart, dispatchAction] = useReducer(cartReducer, { items: ['tea'] }, undefined, {
        identify: 'Cart',
      });
      dispatch = dispatchAction;
      return <p>{cart.items.join()}</p>;
    }
    render(<UndefinedInit />);
    act(() => dispatch(ADD_MILK));
    await untilSent();

    expect(sentEvents(requests).map(({ value, action }) => ({ value, action }))).toEqual([
      { value: { items: ['tea'] }, action: undefined },
      { value: { items: ['tea', 'milk'] }, action: ADD_MILK },
    ]);
  });

  it('is React’s hook with init and no label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const init = vi.fn((names: string[]) => ({ items: names }));
    function InitCart() {
      const [cart] = useReducer(cartReducer, ['tea'], init);
      return <p>{cart.items.join()}</p>;
    }
    const { container } = render(<InitCart />);
    await untilSent();

    expect(container.textContent).toBe('tea');
    expect(init).toHaveBeenCalledTimes(1);
    expect(sentEvents(requests)).toEqual([]);
  });
});

describe('useReducer as React’s own hook', () => {
  it('is React’s hook, and reports nothing, without a label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = render(<CartView />);
    act(() => dispatchers.cart(ADD_TEA));
    await untilSent();

    expect(container.textContent).toBe('tea');
    expect(sentEvents(requests)).toEqual([]);
  });

  it('hands out the same dispatch on every render, as React’s does', () => {
    const dispatches: unknown[] = [];
    function Cart() {
      const [cart, dispatch] = useReducer(cartReducer, { items: [] }, { identify: 'Cart' });
      dispatches.push(dispatch);
      dispatchers.cart = dispatch;
      return <p>{cart.items.join()}</p>;
    }
    render(<Cart />);
    act(() => dispatchers.cart(ADD_TEA));
    act(() => dispatchers.cart(ADD_MILK));

    expect(dispatches).toHaveLength(3);
    expect(new Set(dispatches).size).toBe(1);
  });

  it('calls the reducer and renders exactly as often as React’s own hook, in StrictMode too', () => {
    const counts = { labelledRenders: 0, plainRenders: 0, labelledCalls: 0, plainCalls: 0 };
    const send = { labelled: (_action: CartAction) => {}, plain: (_action: CartAction) => {} };
    function labelledReducer(cart: Cart, action: CartAction): Cart {
      counts.labelledCalls += 1;
      return cartReducer(cart, action);
    }
    function plainReducer(cart: Cart, action: CartAction): Cart {
      counts.plainCalls += 1;
      return cartReducer(cart, action);
    }
    function Labelled() {
      counts.labelledRenders += 1;
      const [cart, dispatch] = useReducer(labelledReducer, { items: [] }, { identify: 'Cart' });
      send.labelled = dispatch;
      return <p>{cart.items.join()}</p>;
    }
    function Plain() {
      counts.plainRenders += 1;
      const [cart, dispatch] = React.useReducer(plainReducer, { items: [] });
      send.plain = dispatch;
      return <p>{cart.items.join()}</p>;
    }
    // Each in a root of its own: React 16 and 17 skip the render of an update that changes
    // nothing only when no render has touched the component since its own last one, and the
    // render of a sibling does
    for (const Twin of [Labelled, Plain]) {
      render(
        <React.StrictMode>
          <Twin />
        </React.StrictMode>,
      );
    }
    const actions: CartAction[] = [ADD_TEA, { type: 'keep' }, ADD_MILK, { type: 'clear' }];
    for (const action of actions) {
      act(() => send.labelled(action));
      act(() => send.plain(action));
    }
    act(() => {
      send.labelled(ADD_TEA);
      send.labelled(ADD_MILK);
    });
    act(() => {
      send.plain(ADD_TEA);
      send.plain(ADD_MILK);
    });

    expect(counts.labelledRenders).toBe(counts.plainRenders);
    expect(counts.labelledCalls).toBe(counts.plainCalls);
  });

  it('lets an error the reducer throws reach the error boundary, as React’s does', () => {
    function failingReducer(): Cart {
      throw new Error('broken cart');
    }
    let dispatch: () => void = () => {};
    function Cart() {
      const [cart, dispatchAction] = useReducer(
        failingReducer,
        { items: [] },
        { identify: 'Cart' },
      );
      dispatch = dispatchAction;
      return <p>{cart.items.join()}</p>;
    }
    const { container } = render(
      <ErrorBoundary>
        <Cart />
      </ErrorBoundary>,
    );
    silenceErrorReports(() => act(() => dispatch()));

    expect(container.textContent).toBe('Caught: broken cart');
  });
});

type CountAction = { type: 'like' } | { type: 'unlike' } | { type: 'view' };

const LIKE: CountAction = { type: 'like' };
const UNLIKE: CountAction = { type: 'unlike' };
const VIEW: CountAction = { type: 'view' };

function countReducer(count: number, action: CountAction): number {
  return action.type === 'unlike' ? count - 1 : count + 1;
}

/** Hands a test the `dispatch` of the counter, to call from outside it. */
const counter = { dispatch: (_action: CountAction) => {} };

function Counter() {
  const [count, dispatch] = useReducer(countReducer, 0, { identify: 'Count' });
  counter.dispatch = dispatch;
  return <b>{count}</b>;
}

/** React 18+ only: lets a test mark an update as a transition. */
const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;
const itWithTransitions = it.skipIf(startTransition === undefined);

function valuesAndActions(requests: ReturnType<typeof captureRequests>) {
  return sentEvents(requests).map(({ value, action }) => ({ value, action }));
}

describe('the actions a commit of useReducer lists', () => {
  it('are every action its render applied, when the state comes back to a value it had', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(<Counter />);
    act(() => {
      counter.dispatch(LIKE);
      counter.dispatch(UNLIKE);
      counter.dispatch(LIKE);
    });
    await untilSent();

    expect(valuesAndActions(requests)).toEqual([
      { value: 0, action: undefined },
      { value: 1, action: { batched: [LIKE, UNLIKE, LIKE] } },
    ]);
  });

  it('are every action of the render in StrictMode too, where React 19 calls the reducer twice', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(
      <React.StrictMode>
        <Counter />
      </React.StrictMode>,
    );
    act(() => {
      counter.dispatch(LIKE);
      counter.dispatch(UNLIKE);
      counter.dispatch(LIKE);
    });
    await untilSent();

    expect(valuesAndActions(requests)).toEqual([
      { value: 0, action: undefined },
      { value: 1, action: { batched: [LIKE, UNLIKE, LIKE] } },
    ]);
  });

  it('are the first hundred, with a count of those after them, when the render applied more', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(<Counter />);
    act(() => {
      for (let view = 0; view < 150; view += 1) {
        counter.dispatch(VIEW);
      }
    });
    await untilSent();

    expect(sentEvents(requests)[1]).toMatchObject({
      value: 150,
      action: { batched: Array.from({ length: 100 }, () => VIEW), actionsNotListed: 50 },
    });
  });

  it('leave out the actions of a commit that changed nothing, which reports nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(<Counter />);
    act(() => {
      counter.dispatch(LIKE);
      counter.dispatch(UNLIKE);
    });
    act(() => counter.dispatch(VIEW));
    await untilSent();

    expect(valuesAndActions(requests)).toEqual([
      { value: 0, action: undefined },
      { value: 1, action: VIEW },
    ]);
  });

  it('leave out an action that changed the state in place and returned it, as React sees no change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    type ListAction = { type: 'add'; item: string } | { type: 'push'; item: string };
    let dispatch: (action: ListAction) => void = () => {};
    function List() {
      const [items, dispatchAction] = useReducer(
        (list: string[], action: ListAction) => {
          if (action.type === 'push') {
            list.push(action.item);
            return list;
          }
          return [...list, action.item];
        },
        [],
        { identify: 'List' },
      );
      dispatch = dispatchAction;
      return <p>{items.join()}</p>;
    }
    render(<List />);
    act(() => {
      dispatch({ type: 'add', item: 'tea' });
      dispatch({ type: 'push', item: 'milk' });
    });
    await untilSent();

    expect(sentEvents(requests)[1]).toMatchObject({
      value: ['tea', 'milk'],
      action: { type: 'add', item: 'tea' },
    });
  });

  it('include a dispatch made during the render, with the action that led to it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Echo(props: { word: string }) {
      const [heard, dispatch] = useReducer(
        (words: string[], word: string) => [...words, word],
        [],
        { identify: 'Heard' },
      );
      if (heard[heard.length - 1] !== props.word) {
        dispatch(props.word);
      }
      return <p>{heard.join()}</p>;
    }
    const { rerender } = render(<Echo word="hello" />);
    rerender(<Echo word="again" />);
    await untilSent();

    expect(valuesAndActions(requests)).toEqual([
      { value: ['hello'], action: undefined },
      { value: ['hello', 'again'], action: 'again' },
    ]);
  });

  it('are those of each hook, when one component has two', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const send = { likes: (_action: CountAction) => {}, views: (_action: CountAction) => {} };
    function Post() {
      const [likes, dispatchLike] = useReducer(countReducer, 0, { identify: 'Likes' });
      const [views, dispatchView] = useReducer(countReducer, 0, { identify: 'Views' });
      send.likes = dispatchLike;
      send.views = dispatchView;
      return <p>{likes + views}</p>;
    }
    render(<Post />);
    act(() => {
      send.views(VIEW);
      send.likes(LIKE);
      send.views(VIEW);
    });
    await untilSent();

    expect(sentEvents(requests).map(({ identify, action }) => [identify, action])).toEqual([
      ['Likes', undefined],
      ['Views', undefined],
      ['Likes', LIKE],
      ['Views', { batched: [VIEW, VIEW] }],
    ]);
  });

  itWithTransitions(
    'list again, after a transition React held back, the urgent action it had committed first',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      render(<Counter />);
      act(() => {
        startTransition?.(() => counter.dispatch(VIEW));
        counter.dispatch(LIKE);
      });
      await untilSent();

      expect(valuesAndActions(requests)).toEqual([
        { value: 0, action: undefined },
        { value: 1, action: LIKE },
        { value: 2, action: { batched: [VIEW, LIKE] } },
      ]);
    },
  );
});
