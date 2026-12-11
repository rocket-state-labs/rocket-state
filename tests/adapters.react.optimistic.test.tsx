import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useOptimistic } from '../src/adapters/react';
import { captureRequests, sentEvents, untilSent, type SentRequest } from './helpers/mcpRequests';
import { act, cleanup, render, silenceErrorReports } from './helpers/reactHarness';

/** React 19 only: `useOptimistic`, and a transition that awaits. */
const hasOptimistic = typeof (React as { useOptimistic?: unknown }).useOptimistic === 'function';
const itWithOptimistic = it.skipIf(!hasOptimistic);

type AsyncTransition = (work: () => Promise<void>) => void;
type AsyncAct = (work: () => Promise<void>) => Promise<void>;

/** Starts an async transition, as a form's action or a click handler of React 19 does. */
function startAsyncTransition(work: () => Promise<void>): void {
  (React as unknown as { startTransition: AsyncTransition }).startTransition(work);
}

/** Runs `work` inside React's `act` that awaits, so transitions and effects finish. */
async function actAndWait(work: () => void | Promise<void>): Promise<void> {
  const asyncAct = (React as unknown as { act: AsyncAct }).act;
  await asyncAct(async () => {
    await work();
  });
}

/** A promise a test settles when it chooses. */
function createGate() {
  let resolve: () => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<void>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

/** The value, the action and the origin of every report sent, in order. */
function reportsSent(requests: SentRequest[]) {
  return sentEvents(requests).map(({ value, action, origin }) => ({ value, action, origin }));
}

const appendSending = (messages: string[], text: string) => [...messages, `${text} (sending)`];

/** A chat that shows a message at once, and the server's list once it has answered. */
interface Chat {
  send(text: string, reply: Promise<void>, isSaved: boolean): Promise<void>;
}

function renderChat(chat: Chat) {
  function Thread() {
    const [messages, setMessages] = React.useState(['hi']);
    const [shown, addShown] = useOptimistic(messages, appendSending, {
      identify: 'Messages shown',
    });
    chat.send = async (text, reply, isSaved) => {
      addShown(text);
      await reply;
      // (After an `await`, React needs the update marked as part of the transition again)
      if (isSaved) {
        React.startTransition(() => setMessages((saved) => [...saved, text]));
      }
    };
    return <p>{shown.join(', ')}</p>;
  }
  return render(<Thread />);
}

afterEach(async () => {
  cleanup();
  // (An unmounted hook ends its report once the turn is over)
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('useOptimistic with a label', () => {
  itWithOptimistic(
    'reports the state shown, not optimistic, when the component mounts',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      renderChat({ send: async () => {} });
      await untilSent();

      expect(reportsSent(requests)).toEqual([
        { value: { state: ['hi'], isOptimistic: false }, action: undefined, origin: undefined },
      ]);
    },
  );

  itWithOptimistic(
    'reports the optimistic state with what the setter was given, then the confirmed one',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const chat: Chat = { send: async () => {} };
      const { container } = renderChat(chat);
      const reply = createGate();
      await actAndWait(() => startAsyncTransition(() => chat.send('yo', reply.promise, true)));
      const shownWhileSending = container.textContent;
      await actAndWait(() => reply.resolve());
      await untilSent();

      expect(shownWhileSending).toBe('hi, yo (sending)');
      expect(container.textContent).toBe('hi, yo');
      expect(reportsSent(requests)).toEqual([
        { value: { state: ['hi'], isOptimistic: false }, action: undefined, origin: undefined },
        {
          value: { state: ['hi', 'yo (sending)'], isOptimistic: true },
          action: 'yo',
          origin: undefined,
        },
        {
          value: { state: ['hi', 'yo'], isOptimistic: false },
          action: undefined,
          origin: 'settled',
        },
      ]);
    },
  );

  itWithOptimistic(
    'reports the confirmed value under the update still pending, when it arrives outside the transition',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let send: (text: string, reply: Promise<void>) => Promise<void> = async () => {};
      function Thread() {
        const [messages, setMessages] = React.useState(['hi']);
        const [shown, addShown] = useOptimistic(messages, appendSending, {
          identify: 'Messages shown',
        });
        send = async (text, reply) => {
          addShown(text);
          await reply;
          // (Not marked as part of the transition: React renders it at once, and the
          // update still pending on top of it)
          setMessages((saved) => [...saved, text]);
        };
        return <p>{shown.join(', ')}</p>;
      }
      render(<Thread />);
      const reply = createGate();
      await actAndWait(() => startAsyncTransition(() => send('yo', reply.promise)));
      await actAndWait(() => reply.resolve());
      await untilSent();

      expect(reportsSent(requests).slice(1)).toEqual([
        {
          value: { state: ['hi', 'yo (sending)'], isOptimistic: true },
          action: 'yo',
          origin: undefined,
        },
        {
          value: { state: ['hi', 'yo', 'yo (sending)'], isOptimistic: true },
          action: undefined,
          origin: undefined,
        },
        {
          value: { state: ['hi', 'yo'], isOptimistic: false },
          action: undefined,
          origin: 'settled',
        },
      ]);
    },
  );

  itWithOptimistic(
    'reports the roll-back when the transition ends with nothing saved',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const chat: Chat = { send: async () => {} };
      const { container } = renderChat(chat);
      const reply = createGate();
      await actAndWait(() => startAsyncTransition(() => chat.send('yo', reply.promise, false)));
      await actAndWait(() => reply.resolve());
      await untilSent();

      expect(container.textContent).toBe('hi');
      expect(reportsSent(requests).slice(1)).toEqual([
        {
          value: { state: ['hi', 'yo (sending)'], isOptimistic: true },
          action: 'yo',
          origin: undefined,
        },
        { value: { state: ['hi'], isOptimistic: false }, action: undefined, origin: 'settled' },
      ]);
    },
  );

  itWithOptimistic(
    'lists what the setter was given since the last commit, though React applies every update again',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const chat: Chat = { send: async () => {} };
      renderChat(chat);
      const reply = createGate();
      await actAndWait(() => {
        startAsyncTransition(() => chat.send('yo', reply.promise, true));
      });
      await actAndWait(() => {
        startAsyncTransition(() => chat.send('there', reply.promise, true));
      });
      await actAndWait(() => reply.resolve());
      await untilSent();

      expect(reportsSent(requests).slice(1)).toEqual([
        {
          value: { state: ['hi', 'yo (sending)'], isOptimistic: true },
          action: 'yo',
          origin: undefined,
        },
        {
          value: { state: ['hi', 'yo (sending)', 'there (sending)'], isOptimistic: true },
          action: 'there',
          origin: undefined,
        },
        {
          value: { state: ['hi', 'yo', 'there'], isOptimistic: false },
          action: undefined,
          origin: 'settled',
        },
      ]);
    },
  );

  itWithOptimistic(
    'takes a value or a function without a reducer, and lists neither: the state shows it',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let setShownCount: (next: number | ((count: number) => number)) => void = () => {};
      function Likes() {
        const [shownCount, setShown] = useOptimistic(3, { identify: 'Likes shown' });
        setShownCount = setShown;
        return <p>{shownCount}</p>;
      }
      const { container } = render(<Likes />);
      const reply = createGate();
      await actAndWait(() =>
        startAsyncTransition(async () => {
          setShownCount(10);
          setShownCount((count) => count + 1);
          await reply.promise;
        }),
      );
      const shownWhilePending = container.textContent;
      await actAndWait(() => reply.resolve());
      await untilSent();

      expect(shownWhilePending).toBe('11');
      expect(container.textContent).toBe('3');
      expect(reportsSent(requests).slice(1)).toEqual([
        { value: { state: 11, isOptimistic: true }, action: undefined, origin: undefined },
        { value: { state: 3, isOptimistic: false }, action: undefined, origin: 'settled' },
      ]);
    },
  );

  itWithOptimistic(
    'forgets what the setter was given at a commit that changed nothing, so a later one does not list it',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let addShown: (text: string) => void = () => {};
      const saved = ['hi'];
      function Thread(props: { theme: string }) {
        const [shown, add] = useOptimistic(
          saved,
          (messages: string[], text: string) => (text === '' ? messages : [...messages, text]),
          { identify: 'Shown' },
        );
        addShown = add;
        return <p className={props.theme}>{shown.join()}</p>;
      }
      const { rerender } = render(<Thread theme="light" />);
      await actAndWait(() => startAsyncTransition(async () => addShown('')));
      // (A commit of the component that leaves the value as it was)
      rerender(<Thread theme="dark" />);
      const reply = createGate();
      await actAndWait(() =>
        startAsyncTransition(async () => {
          addShown('yo');
          await reply.promise;
        }),
      );
      await untilSent();
      const reported = reportsSent(requests).slice(1);
      await actAndWait(() => reply.resolve());

      expect(reported).toEqual([
        { value: { state: ['hi', 'yo'], isOptimistic: true }, action: 'yo', origin: undefined },
      ]);
    },
  );

  itWithOptimistic(
    'names no origin for a new value passed in while nothing optimistic is shown',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      function Likes(props: { count: number }) {
        const [shown] = useOptimistic(props.count, { identify: 'Likes shown' });
        return <p>{shown}</p>;
      }
      const { rerender } = render(<Likes count={1} />);
      rerender(<Likes count={2} />);
      await untilSent();

      expect(reportsSent(requests)).toEqual([
        { value: { state: 1, isOptimistic: false }, action: undefined, origin: undefined },
        { value: { state: 2, isOptimistic: false }, action: undefined, origin: undefined },
      ]);
    },
  );

  itWithOptimistic('writes a FormData the setter was given as its entries', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let addComment: (form: FormData) => void = () => {};
    function Comments() {
      const [shown, add] = useOptimistic(
        [] as string[],
        (comments: string[], form: FormData) => [...comments, String(form.get('text'))],
        { identify: 'Comments shown' },
      );
      addComment = add;
      return <p>{shown.join()}</p>;
    }
    render(<Comments />);
    const form = new FormData();
    form.append('text', 'Nice');
    const reply = createGate();
    await actAndWait(() =>
      startAsyncTransition(async () => {
        addComment(form);
        await reply.promise;
      }),
    );
    await actAndWait(() => reply.resolve());
    await untilSent();

    expect(sentEvents(requests)[1].action).toEqual({ text: 'Nice' });
  });

  itWithOptimistic('sends nothing while no session is on, and shows what React shows', async () => {
    const requests = captureRequests();
    const chat: Chat = { send: async () => {} };
    const { container } = renderChat(chat);
    const reply = createGate();
    await actAndWait(() => startAsyncTransition(() => chat.send('yo', reply.promise, true)));
    const shownWhileSending = container.textContent;
    await actAndWait(() => reply.resolve());
    await untilSent();

    expect(shownWhileSending).toBe('hi, yo (sending)');
    expect(container.textContent).toBe('hi, yo');
    expect(requests).toHaveLength(0);
  });
});

describe('useOptimistic as React’s own hook', () => {
  itWithOptimistic('is React’s hook, and reports nothing, without a label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let addShown: (text: string) => void = () => {};
    function Thread() {
      const [shown, add] = useOptimistic(['hi'], appendSending);
      addShown = add;
      return <p>{shown.join(', ')}</p>;
    }
    const { container } = render(<Thread />);
    const reply = createGate();
    await actAndWait(() =>
      startAsyncTransition(async () => {
        addShown('yo');
        await reply.promise;
      }),
    );
    const shownWhileSending = container.textContent;
    await actAndWait(() => reply.resolve());
    await untilSent();

    expect(shownWhileSending).toBe('hi, yo (sending)');
    expect(sentEvents(requests)).toEqual([]);
  });

  itWithOptimistic('hands out React’s stable setter', async () => {
    const setters: unknown[] = [];
    let addShown: (text: string) => void = () => {};
    function Thread() {
      const [shown, add] = useOptimistic(['hi'], appendSending, { identify: 'Shown' });
      setters.push(add);
      addShown = add;
      return <p>{shown.join(', ')}</p>;
    }
    render(<Thread />);
    await actAndWait(() =>
      startAsyncTransition(async () => {
        addShown('yo');
      }),
    );

    expect(setters.length).toBeGreaterThan(1);
    expect(new Set(setters).size).toBe(1);
  });

  itWithOptimistic(
    'calls the reducer exactly as often as React’s own hook, in StrictMode too',
    async () => {
      const calls = { labelled: 0, plain: 0 };
      const setters: Record<string, (text: string) => void> = {};
      function Labelled() {
        const [shown, add] = useOptimistic(
          ['hi'],
          (messages: string[], text: string) => {
            calls.labelled += 1;
            return [...messages, text];
          },
          { identify: 'Shown' },
        );
        setters.labelled = add;
        return <p>{shown.join()}</p>;
      }
      function Plain() {
        const [shown, add] = React.useOptimistic(['hi'], (messages: string[], text: string) => {
          calls.plain += 1;
          return [...messages, text];
        });
        setters.plain = add;
        return <p>{shown.join()}</p>;
      }
      for (const Twin of [Labelled, Plain]) {
        render(
          <React.StrictMode>
            <Twin />
          </React.StrictMode>,
        );
      }
      const reply = createGate();
      for (const name of ['labelled', 'plain']) {
        await actAndWait(() =>
          startAsyncTransition(async () => {
            setters[name]('yo');
            await reply.promise;
          }),
        );
      }
      await actAndWait(() => reply.resolve());

      expect(calls.labelled).toBeGreaterThan(0);
      expect(calls.labelled).toBe(calls.plain);
    },
  );

  it.skipIf(hasOptimistic)(
    'throws what calling React’s missing hook throws, before React 19',
    () => {
      function Shown() {
        useOptimistic(0, { identify: 'Shown' });
        return null;
      }

      expect(() => silenceErrorReports(() => render(<Shown />))).toThrow(TypeError);
    },
  );

  itWithOptimistic('renders to a string on a server, reporting nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Shown() {
      const [shown] = useOptimistic(['hi'], appendSending, { identify: 'Shown' });
      return <p>{shown.join()}</p>;
    }
    const html = renderToString(<Shown />);
    await untilSent();

    expect(html).toBe('<p>hi</p>');
    expect(sentEvents(requests)).toEqual([]);
  });
});
