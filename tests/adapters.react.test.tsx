import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useState } from '../src/adapters/react';
import {
  captureRequests,
  eventTypes,
  sentEvents,
  untilSent,
  type SentRequest,
} from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';

/** Hands a test the setter a component rendered with, to call from outside it. */
interface Controls<Value> {
  setValue: React.Dispatch<React.SetStateAction<Value>>;
}

function createControls<Value>(): Controls<Value> {
  return { setValue: () => {} };
}

afterEach(async () => {
  cleanup();
  // (An unmounted hook ends its report once the turn is over)
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('useState with a label', () => {
  it('reports the state when the component mounts', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Cart() {
      const [items] = useState(['tea'], { identify: 'Cart items' });
      return <p>{items.join()}</p>;
    }
    render(<Cart />);
    await untilSent();

    expect(eventTypes(requests)).toEqual(['useState/Cart items']);
    expect(requests[0].batch.state).toEqual({ 'Cart items': ['tea'] });
  });

  it('reports the state after every commit that changed it, a functional update too', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const controls = createControls<number>();
    function Counter() {
      const [count, setCount] = useState(0, { identify: 'Count' });
      controls.setValue = setCount;
      return <b>{count}</b>;
    }
    render(<Counter />);
    act(() => controls.setValue(5));
    act(() => controls.setValue((count) => count + 1));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 5, 6]);
    expect(sentEvents(requests).every((event) => event.action === undefined)).toBe(true);
  });

  it('reports nothing for a set that leaves the state as it was', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const controls = createControls<string>();
    function Name() {
      const [name, setName] = useState('Ada', { identify: 'Name' });
      controls.setValue = setName;
      return <b>{name}</b>;
    }
    render(<Name />);
    act(() => controls.setValue('Ada'));
    act(() => controls.setValue((name) => name));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual(['Ada']);
  });

  it('reports updates React batched into one commit once, with the state that commit shows', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const controls = createControls<number>();
    function Counter() {
      const [count, setCount] = useState(0, { identify: 'Count' });
      controls.setValue = setCount;
      return <b>{count}</b>;
    }
    const { container } = render(<Counter />);
    act(() => {
      controls.setValue(1);
      controls.setValue((count) => count + 1);
      controls.setValue((count) => count + 1);
    });
    await untilSent();

    expect(container.textContent).toBe('3');
    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 3]);
  });

  it('writes a value JSON cannot hold with the tags of the wire', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Tags() {
      const [tags] = useState(() => ({ ids: new Set([1]), since: new Date(0) }), {
        identify: 'Tags',
      });
      return <b>{tags.ids.size}</b>;
    }
    render(<Tags />);
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({
      ids: { __type: 'Set', value: [1] },
      since: { __type: 'Date', value: '1970-01-01T00:00:00.000Z' },
    });
  });

  it('stops reporting when the component unmounts', async () => {
    const requests = captureRequests();
    function Name() {
      const [name] = useState('Ada', { identify: 'Name' });
      return <b>{name}</b>;
    }
    const { unmount } = render(<Name />);
    unmount();
    await untilSent();
    rocketStateMcp.enable();
    await untilSent();

    expect(sentEvents(requests)).toEqual([]);
  });

  it('ends the old label and connects the new one when the label changes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Row(props: { id: number }) {
      const [title] = useState('Draft', { identify: `Row ${props.id}` });
      return <b>{title}</b>;
    }
    const { rerender } = render(<Row id={1} />);
    rerender(<Row id={2} />);
    await untilSent();
    rocketStateMcp.disable();
    rocketStateMcp.enable();
    await untilSent();

    expect(eventTypes(requests)).toEqual(['useState/Row 1', 'useState/Row 2', 'useState/Row 2']);
  });

  it('reports the state of every mounted component under one label, the last commit winning', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Row(props: { title: string }) {
      const [title] = useState(props.title, { identify: 'Row' });
      return <b>{title}</b>;
    }
    render(
      <>
        <Row title="first" />
        <Row title="second" />
      </>,
    );
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual(['first', 'second']);
    expect(requests[0].batch.state).toEqual({ Row: 'second' });
  });

  it('tells a session that starts later what the last commit shows', async () => {
    const requests = captureRequests();
    const controls = createControls<number>();
    function Counter() {
      const [count, setCount] = useState(0, { identify: 'Count' });
      controls.setValue = setCount;
      return <b>{count}</b>;
    }
    render(<Counter />);
    act(() => controls.setValue(4));
    rocketStateMcp.enable();
    act(() => controls.setValue(9));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([4, 9]);
  });

  it('leaves the state working as before, and sends nothing, while no session is on', async () => {
    const requests = captureRequests();
    const controls = createControls<number>();
    function Counter() {
      const [count, setCount] = useState(0, { identify: 'Count' });
      controls.setValue = setCount;
      return <b>{count}</b>;
    }
    const { container } = render(<Counter />);
    act(() => controls.setValue((count) => count + 2));
    await untilSent();

    expect(container.textContent).toBe('2');
    expect(requests).toHaveLength(0);
  });
});

describe('useState as React’s own hook', () => {
  it('is React’s hook, and reports nothing, without a label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const controls = createControls<number>();
    function Counter() {
      const [count, setCount] = useState(1);
      controls.setValue = setCount;
      return <b>{count}</b>;
    }
    const { container } = render(<Counter />);
    act(() => controls.setValue(2));
    await untilSent();

    expect(container.textContent).toBe('2');
    expect(sentEvents(requests)).toEqual([]);
  });

  it('starts at undefined when it is given nothing, as React’s does', () => {
    const seen: unknown[] = [];
    function Empty() {
      const [value] = useState<string>();
      seen.push(value);
      return null;
    }
    render(<Empty />);

    expect(seen).toEqual([undefined]);
  });

  it('calls a lazy initialiser once, with or without a label', () => {
    const makeItems = vi.fn(() => ['tea']);
    const makeLabelledItems = vi.fn(() => ['tea']);
    const controls = createControls<string[]>();
    function Cart() {
      const [items, setItems] = useState(makeItems);
      useState(makeLabelledItems, { identify: 'Cart' });
      controls.setValue = setItems;
      return <b>{items.length}</b>;
    }
    render(<Cart />);
    act(() => controls.setValue(['tea', 'milk']));

    expect(makeItems).toHaveBeenCalledTimes(1);
    expect(makeLabelledItems).toHaveBeenCalledTimes(1);
  });

  it('hands out the same setter on every render, as React’s does', () => {
    const setters: unknown[] = [];
    const controls = createControls<number>();
    function Counter() {
      const [count, setCount] = useState(0, { identify: 'Count' });
      setters.push(setCount);
      controls.setValue = setCount;
      return <b>{count}</b>;
    }
    render(<Counter />);
    act(() => controls.setValue(1));
    act(() => controls.setValue(2));

    expect(setters).toHaveLength(3);
    expect(new Set(setters).size).toBe(1);
  });

  it('renders exactly as often as React’s own hook, in StrictMode as well', () => {
    const renders = { labelled: 0, plain: 0 };
    const controls = { labelled: createControls<number>(), plain: createControls<number>() };
    function Labelled() {
      renders.labelled += 1;
      const [count, setCount] = useState(0, { identify: 'Count' });
      controls.labelled.setValue = setCount;
      return <b>{count}</b>;
    }
    function Plain() {
      renders.plain += 1;
      const [count, setCount] = React.useState(0);
      controls.plain.setValue = setCount;
      return <b>{count}</b>;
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
    for (const value of [1, 1, 2]) {
      act(() => controls.labelled.setValue(value));
      act(() => controls.plain.setValue(value));
    }

    expect(renders.labelled).toBe(renders.plain);
  });
});

describe('useState in StrictMode', () => {
  it('reports the mount once and each change once', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const controls = createControls<number>();
    function Counter() {
      const [count, setCount] = useState(0, { identify: 'Count' });
      controls.setValue = setCount;
      return <b>{count}</b>;
    }
    render(
      <React.StrictMode>
        <Counter />
      </React.StrictMode>,
    );
    act(() => controls.setValue(1));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 1]);
  });

  it('still ends the report when the component unmounts', async () => {
    const requests = captureRequests();
    function Name() {
      const [name] = useState('Ada', { identify: 'Name' });
      return <b>{name}</b>;
    }
    const { unmount } = render(
      <React.StrictMode>
        <Name />
      </React.StrictMode>,
    );
    unmount();
    await untilSent();
    rocketStateMcp.enable();
    await untilSent();

    expect(sentEvents(requests)).toEqual([]);
  });
});

/** What a session that starts now is told: the label and value of every connected report. */
async function toldToANewSession(requests: SentRequest[]): Promise<Array<[string, unknown]>> {
  rocketStateMcp.disable();
  requests.length = 0;
  rocketStateMcp.enable();
  await untilSent();
  return sentEvents(requests).map(({ identify, value }) => [identify, value]);
}

describe('a report through the effects React cleans up and sets up again', () => {
  it('stays one report through the remount StrictMode makes as a component mounts', async () => {
    const requests = captureRequests();
    const controls = createControls<number>();
    function Counter() {
      const [count, setCount] = useState(0, { identify: 'Count' });
      controls.setValue = setCount;
      return <b>{count}</b>;
    }
    render(
      <React.StrictMode>
        <Counter />
      </React.StrictMode>,
    );
    await untilSent();
    const told = await toldToANewSession(requests);
    act(() => controls.setValue(1));
    await untilSent();

    expect(told).toEqual([['Count', 0]]);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 1]);
  });

  it('ends, while one mounted in its place in the same commit goes on under the label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Name(props: { initial: string }) {
      const [name] = useState(props.initial, { identify: 'Name' });
      return <b>{name}</b>;
    }
    const { rerender } = render(<Name key="first" initial="Ada" />);
    rerender(<Name key="second" initial="Grace" />);
    await untilSent();
    const reported = sentEvents(requests).map((event) => event.value);

    expect(reported).toEqual(['Ada', 'Grace']);
    expect(await toldToANewSession(requests)).toEqual([['Name', 'Grace']]);
  });

  it('follows each hook when two components swap their labels in one commit', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const setters: Record<string, (text: string) => void> = {};
    function Field(props: { label: string; initial: string }) {
      const [text, setText] = useState(props.initial, { identify: props.label });
      setters[props.initial] = setText;
      return <b>{text}</b>;
    }
    const { rerender } = render(
      <>
        <Field key="x" label="Left" initial="x" />
        <Field key="y" label="Right" initial="y" />
      </>,
    );
    rerender(
      <>
        <Field key="x" label="Right" initial="x" />
        <Field key="y" label="Left" initial="y" />
      </>,
    );
    await untilSent();
    act(() => setters.x('x, edited'));
    await untilSent();
    const reported = sentEvents(requests).map(({ identify, value }) => [identify, value]);

    expect(reported).toEqual([
      ['Left', 'x'],
      ['Right', 'y'],
      ['Right', 'x'],
      ['Left', 'y'],
      ['Right', 'x, edited'],
    ]);
    expect(await toldToANewSession(requests)).toEqual([
      ['Right', 'x, edited'],
      ['Left', 'y'],
    ]);
  });
});
