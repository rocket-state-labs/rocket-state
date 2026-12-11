import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useMemo } from '../src/adapters/react';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';

/** Hands a test the setter of the prices a component sums, to call from outside it. */
const controls = { setPrices: (_prices: number[]) => {}, setNote: (_note: string) => {} };

function Total(props: { identify?: string; factory?: (prices: number[]) => number }) {
  const [prices, setPrices] = React.useState([1, 2]);
  const [note, setNote] = React.useState('');
  controls.setPrices = setPrices;
  controls.setNote = setNote;
  const sum =
    props.factory ?? ((list: number[]) => list.reduce((total, price) => total + price, 0));
  const options = props.identify === undefined ? undefined : { identify: props.identify };
  const total = useMemo(() => sum(prices), [prices], options);
  return (
    <p>
      {total}
      {note}
    </p>
  );
}

afterEach(async () => {
  cleanup();
  // (An unmounted hook ends its report once the turn is over)
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('useMemo with a label', () => {
  it('reports the remembered value, as state, when it is first committed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(<Total identify="Cart total" />);
    await untilSent();

    expect(eventTypes(requests)).toEqual(['useMemo/Cart total']);
    expect(requests[0].batch.state).toEqual({ 'Cart total': 3 });
  });

  it('reports each new value it remembers, and nothing for a render that kept the old one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    render(<Total identify="Cart total" />);
    act(() => controls.setNote('!'));
    act(() => controls.setPrices([4, 5]));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([3, 9]);
  });

  it('reports a value made again on every render, when it is given no list', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let setCount: (count: number) => void = () => {};
    function Doubled() {
      const [count, setState] = React.useState(1);
      setCount = setState;
      const doubled = useMemo(() => ({ doubled: count * 2 }), undefined, { identify: 'Doubled' });
      return <b>{doubled.doubled}</b>;
    }
    render(<Doubled />);
    act(() => setCount(2));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { doubled: 2 },
      { doubled: 4 },
    ]);
  });

  it('stops reporting when the component unmounts', async () => {
    const requests = captureRequests();
    const { unmount } = render(<Total identify="Cart total" />);
    unmount();
    await untilSent();
    rocketStateMcp.enable();
    await untilSent();

    expect(sentEvents(requests)).toEqual([]);
  });

  it('sends nothing while no session is on', async () => {
    const requests = captureRequests();
    const { container } = render(<Total identify="Cart total" />);
    act(() => controls.setPrices([10]));
    await untilSent();

    expect(container.textContent).toBe('10');
    expect(requests).toHaveLength(0);
  });
});

describe('useMemo as React’s own hook', () => {
  it('is React’s hook, and reports nothing, without a label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = render(<Total />);
    act(() => controls.setPrices([7]));
    await untilSent();

    expect(container.textContent).toBe('7');
    expect(sentEvents(requests)).toEqual([]);
  });

  it('calls the factory exactly as often as React’s own hook, in StrictMode too', () => {
    const labelledSum = vi.fn((prices: number[]) => prices.length);
    const plainSum = vi.fn((prices: number[]) => prices.length);
    const setters = { labelled: (_prices: number[]) => {}, plain: (_prices: number[]) => {} };
    function Labelled() {
      const [prices, setPrices] = React.useState([1]);
      setters.labelled = setPrices;
      return <b>{useMemo(() => labelledSum(prices), [prices], { identify: 'Count' })}</b>;
    }
    function Plain() {
      const [prices, setPrices] = React.useState([1]);
      setters.plain = setPrices;
      return <b>{React.useMemo(() => plainSum(prices), [prices])}</b>;
    }
    // (Each in a root of its own, so that neither one's render touches the other)
    for (const Twin of [Labelled, Plain]) {
      render(
        <React.StrictMode>
          <Twin />
        </React.StrictMode>,
      );
    }
    act(() => setters.labelled([1, 2]));
    act(() => setters.plain([1, 2]));

    expect(labelledSum.mock.calls.length).toBe(plainSum.mock.calls.length);
  });
});
