import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useActionState } from '../src/adapters/react';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { act, cleanup, ErrorBoundary, render, silenceErrorReports } from './helpers/reactHarness';

/** React 19 only: `useActionState` and `<form action>`. */
const hasActions = typeof (React as { useActionState?: unknown }).useActionState === 'function';
const itWithActions = it.skipIf(!hasActions);
const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;

type AsyncAct = (work: () => Promise<void>) => Promise<void>;

/** Runs `work` inside React's `act` that awaits (React 18.3 on), so async actions settle. */
async function actAndWait(work: () => void | Promise<void>): Promise<void> {
  const asyncAct = (React as unknown as { act: AsyncAct }).act;
  await asyncAct(async () => {
    await work();
  });
}

/** A promise a test settles when it chooses. */
function createGate<Value>() {
  let resolve: (value: Value) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

/** Runs `work` without the error log React writes for the error a boundary caught. */
async function withoutErrorLog(work: () => Promise<void>): Promise<void> {
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    await work();
  } finally {
    console.error = originalConsoleError;
  }
}

/** The value and the action of every report sent, in order. */
function reportsSent(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests).map(({ value, action }) => ({ value, action }));
}

afterEach(async () => {
  cleanup();
  // (An unmounted hook ends its report once the turn is over)
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('useActionState with a label', () => {
  itWithActions('reports the state, not pending, when the component mounts', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function SignUp() {
      const [message] = useActionState((previous: string) => previous, 'Welcome', {
        identify: 'Sign-up',
      });
      return <p>{message}</p>;
    }
    render(<SignUp />);
    await untilSent();

    expect(reportsSent(requests)).toEqual([
      { value: { state: 'Welcome', isPending: false }, action: undefined },
    ]);
  });

  itWithActions(
    'reports a form’s submission as pending with its entries, then the state it led to',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const reply = createGate<string>();
      async function signUp(_previous: string, form: FormData): Promise<string> {
        const answer = await reply.promise;
        return `${answer} ${String(form.get('email'))}`;
      }
      function SignUp() {
        const [message, submit, isPending] = useActionState(signUp, '', { identify: 'Sign-up' });
        return (
          <form action={submit}>
            <input name="email" defaultValue="ada@example.com" />
            <button type="submit">{isPending ? 'sending' : message}</button>
          </form>
        );
      }
      const { container } = render(<SignUp />);
      await actAndWait(() => container.querySelector('form')?.requestSubmit());
      const shownWhilePending = container.textContent;
      await actAndWait(() => reply.resolve('Welcome'));
      await untilSent();

      expect(shownWhilePending).toBe('sending');
      expect(container.textContent).toBe('Welcome ada@example.com');
      expect(reportsSent(requests)).toEqual([
        { value: { state: '', isPending: false }, action: undefined },
        { value: { state: '', isPending: true }, action: { email: 'ada@example.com' } },
        {
          value: { state: 'Welcome ada@example.com', isPending: false },
          action: { email: 'ada@example.com' },
        },
      ]);
    },
  );

  itWithActions(
    'lists both payloads dispatched before a commit, pending and then applied, in order',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const replies = [createGate<void>(), createGate<void>()];
      let dispatchAdd: (step: number) => void = () => {};
      async function add(total: number, step: number): Promise<number> {
        await replies[step === 1 ? 0 : 1].promise;
        return total + step;
      }
      function Total() {
        const [total, dispatch] = useActionState(add, 0, { identify: 'Total' });
        dispatchAdd = dispatch;
        return <p>{total}</p>;
      }
      render(<Total />);
      await actAndWait(() => {
        startTransition?.(() => dispatchAdd(1));
        startTransition?.(() => dispatchAdd(2));
      });
      await actAndWait(() => replies[0].resolve());
      await actAndWait(() => replies[1].resolve());
      await untilSent();

      expect(reportsSent(requests)).toEqual([
        { value: { state: 0, isPending: false }, action: undefined },
        { value: { state: 0, isPending: true }, action: { batched: [1, 2] } },
        { value: { state: 3, isPending: false }, action: { batched: [1, 2] } },
      ]);
    },
  );

  itWithActions(
    'lists the payload of an action that returned at once with the pending commit and the state’s',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let dispatchRename: (name: string) => void = () => {};
      function Name() {
        const [name, dispatch] = useActionState((_previous: string, next: string) => next, 'Ada', {
          identify: 'Name',
        });
        dispatchRename = dispatch;
        return <p>{name}</p>;
      }
      render(<Name />);
      act(() => startTransition?.(() => dispatchRename('Grace')));
      await untilSent();

      expect(reportsSent(requests)).toEqual([
        { value: { state: 'Ada', isPending: false }, action: undefined },
        { value: { state: 'Ada', isPending: true }, action: 'Grace' },
        { value: { state: 'Grace', isPending: false }, action: 'Grace' },
      ]);
    },
  );

  itWithActions(
    'reports a submission that left the state as it was with the commit that ends pending',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let dispatchCheck: (email: string) => void = () => {};
      function Check() {
        const [error, dispatch] = useActionState(
          (_previous: string, _email: string) => 'Invalid email',
          'Invalid email',
          { identify: 'Check' },
        );
        dispatchCheck = dispatch;
        return <p>{error}</p>;
      }
      render(<Check />);
      act(() => startTransition?.(() => dispatchCheck('ada@')));
      await untilSent();

      expect(reportsSent(requests)).toEqual([
        { value: { state: 'Invalid email', isPending: false }, action: undefined },
        { value: { state: 'Invalid email', isPending: true }, action: 'ada@' },
        { value: { state: 'Invalid email', isPending: false }, action: 'ada@' },
      ]);
    },
  );

  itWithActions(
    'reports a dispatch made outside a transition, which is never pending',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let dispatchStep: (step: number) => void = () => {};
      function Total() {
        const [total, dispatch] = useActionState((sum: number, step: number) => sum + step, 0, {
          identify: 'Total',
        });
        dispatchStep = dispatch;
        return <p>{total}</p>;
      }
      render(<Total />);
      act(() => dispatchStep(4));
      await untilSent();

      expect(reportsSent(requests)).toEqual([
        { value: { state: 0, isPending: false }, action: undefined },
        { value: { state: 4, isPending: false }, action: 4 },
      ]);
    },
  );

  itWithActions(
    'writes a form’s entries, a name sent twice as a list, a file as a tag, none of React’s',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let dispatchForm: (form: FormData) => void = () => {};
      function Upload() {
        const [count, dispatch] = useActionState(
          (_previous: number, form: FormData) => [...form.keys()].length,
          0,
          { identify: 'Upload' },
        );
        dispatchForm = dispatch;
        return <p>{count}</p>;
      }
      render(<Upload />);
      const form = new FormData();
      form.append('tag', 'tea');
      form.append('tag', 'milk');
      form.append('tag', 'honey');
      form.append('photo', new File(['abc'], 'cup.png', { type: 'image/png' }));
      form.append('__proto__', 'kept');
      form.append('$ACTION_ID_signUp', '');
      act(() => dispatchForm(form));
      await untilSent();

      expect(sentEvents(requests)[1].action).toEqual({
        tag: ['tea', 'milk', 'honey'],
        photo: { __type: 'File', value: { name: 'cup.png', size: 3, type: 'image/png' } },
        ['__proto__']: 'kept',
      });
    },
  );

  itWithActions('never sends the password a sign-in form submits', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let submit: (form: FormData) => void = () => {};
    function SignIn() {
      const [message, dispatch] = useActionState(
        (_previous: string, form: FormData) => `Welcome ${String(form.get('email'))}`,
        '',
        { identify: 'Sign-in' },
      );
      submit = dispatch;
      return <p>{message}</p>;
    }
    render(<SignIn />);
    const form = new FormData();
    form.append('email', 'ada@example.com');
    form.append('password', 'hunter2');
    act(() => submit(form));
    await untilSent();

    expect(sentEvents(requests)[1].action).toEqual({
      email: 'ada@example.com',
      password: { __type: 'Redacted' },
    });
    expect(JSON.stringify(requests)).not.toContain('hunter2');
  });

  itWithActions('shows a payload whose own tag throws as it is, throwing nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let dispatchOrder: (order: { id: number }) => void = () => {};
    function Order() {
      const [id, dispatch] = useActionState(
        (_previous: number, order: { id: number }) => order.id,
        0,
        { identify: 'Order' },
      );
      dispatchOrder = dispatch;
      return <p>{id}</p>;
    }
    render(<Order />);
    const order = {
      id: 3,
      get [Symbol.toStringTag](): string {
        throw new Error('No tag');
      },
    };
    act(() => dispatchOrder(order));
    await untilSent();

    expect(sentEvents(requests)[1].action).toEqual({ id: 3 });
  });

  itWithActions(
    'lists the first hundred payloads dispatched before a commit, and counts the rest',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let dispatchStep: (step: number) => void = () => {};
      function Total() {
        const [total, dispatch] = useActionState((sum: number, step: number) => sum + step, 0, {
          identify: 'Total',
        });
        dispatchStep = dispatch;
        return <p>{total}</p>;
      }
      render(<Total />);
      act(() => {
        for (let step = 1; step <= 102; step += 1) {
          dispatchStep(step);
        }
      });
      await untilSent();

      const reported = sentEvents(requests)[1];
      expect(reported.value).toEqual({ state: (102 * 103) / 2, isPending: false });
      expect(reported.action).toEqual({
        batched: Array.from({ length: 100 }, (_, index) => index + 1),
        actionsNotListed: 2,
      });
    },
  );

  itWithActions(
    'forgets the payloads of a commit that changed nothing, so a later one does not list them',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let dispatchStep: (step: number) => void = () => {};
      function Total() {
        const [total, dispatch] = useActionState((sum: number, step: number) => sum + step, 0, {
          identify: 'Total',
        });
        dispatchStep = dispatch;
        return <p>{total}</p>;
      }
      render(<Total />);
      act(() => dispatchStep(0));
      act(() => dispatchStep(5));
      await untilSent();

      expect(reportsSent(requests)).toEqual([
        { value: { state: 0, isPending: false }, action: undefined },
        { value: { state: 5, isPending: false }, action: 5 },
      ]);
    },
  );

  itWithActions(
    'ends the label once the action rejects, which React shows the boundary, and reports nothing more',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const reply = createGate<number>();
      let dispatchSave: () => void = () => {};
      function Save() {
        const [saved, dispatch] = useActionState(async () => reply.promise, 0, {
          identify: 'Save',
        });
        dispatchSave = dispatch;
        return <p>{saved}</p>;
      }
      const { container } = render(
        <ErrorBoundary>
          <Save />
        </ErrorBoundary>,
      );
      await actAndWait(() => startTransition?.(() => dispatchSave()));
      await withoutErrorLog(() => actAndWait(() => reply.reject(new Error('Offline'))));
      await untilSent();

      expect(container.textContent).toBe('Caught: Offline');
      expect(labelsAndEndings(requests)).toEqual(['Save', 'Save', 'Save ended']);
      expect(reportsSent(requests).slice(0, 2)).toEqual([
        { value: { state: 0, isPending: false }, action: undefined },
        { value: { state: 0, isPending: true }, action: undefined },
      ]);
    },
  );

  itWithActions(
    'blames nothing of a component that an action’s error unmounted on the one mounted after it',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const replies = [createGate<number>(), createGate<number>()];
      let dispatchSave: (attempt: number) => void = () => {};
      function Save() {
        const [saved, dispatch] = useActionState(
          async (_previous: number, attempt: number) => replies[attempt].promise,
          0,
          { identify: 'Save' },
        );
        dispatchSave = dispatch;
        return <p>{saved}</p>;
      }
      const { rerender, container } = render(
        <ErrorBoundary key="first">
          <Save />
        </ErrorBoundary>,
      );
      await actAndWait(() => startTransition?.(() => dispatchSave(0)));
      await withoutErrorLog(() => actAndWait(() => replies[0].reject(new Error('Offline'))));
      rerender(
        <ErrorBoundary key="again">
          <Save />
        </ErrorBoundary>,
      );
      await actAndWait(() => startTransition?.(() => dispatchSave(1)));
      await actAndWait(() => replies[1].resolve(7));
      await untilSent();

      expect(container.textContent).toBe('7');
      expect(reportsSent(requests).slice(-2)).toEqual([
        { value: { state: 0, isPending: true }, action: 1 },
        { value: { state: 7, isPending: false }, action: 1 },
      ]);
    },
  );

  itWithActions('does not note a payload React refused, dispatched during render', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const refusals: unknown[] = [];
    let dispatchStep: (step: number) => void = () => {};
    function Total() {
      const [total, dispatch] = useActionState((sum: number, step: number) => sum + step, 0, {
        identify: 'Total',
      });
      if (total === 0 && refusals.length === 0) {
        try {
          dispatch(100);
        } catch (error) {
          refusals.push(error);
        }
      }
      dispatchStep = dispatch;
      return <p>{total}</p>;
    }
    render(<Total />);
    act(() => dispatchStep(2));
    await untilSent();

    expect(refusals).toHaveLength(1);
    expect(reportsSent(requests)).toEqual([
      { value: { state: 0, isPending: false }, action: undefined },
      { value: { state: 2, isPending: false }, action: 2 },
    ]);
  });

  itWithActions('takes the label after a permalink of undefined', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function SignUp() {
      const [message] = useActionState((previous: string) => previous, 'Hello', undefined, {
        identify: 'Sign-up',
      });
      return <p>{message}</p>;
    }
    render(<SignUp />);
    await untilSent();

    expect(sentEvents(requests).map((event) => event.identify)).toEqual(['Sign-up']);
  });

  itWithActions('takes the label after a permalink, as the fourth argument', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function SignUp() {
      const [message] = useActionState((previous: string) => previous, 'Hello', '/sign-up', {
        identify: 'Sign-up',
      });
      return <p>{message}</p>;
    }
    render(<SignUp />);
    await untilSent();

    expect(sentEvents(requests).map((event) => event.identify)).toEqual(['Sign-up']);
  });

  itWithActions('sends nothing while no session is on, and the form works as before', async () => {
    const requests = captureRequests();
    let dispatchStep: (step: number) => void = () => {};
    function Total() {
      const [total, dispatch] = useActionState((sum: number, step: number) => sum + step, 1, {
        identify: 'Total',
      });
      dispatchStep = dispatch;
      return <p>{total}</p>;
    }
    const { container } = render(<Total />);
    act(() => startTransition?.(() => dispatchStep(2)));
    await untilSent();

    expect(container.textContent).toBe('3');
    expect(requests).toHaveLength(0);
  });
});

describe('useActionState as React’s own hook', () => {
  itWithActions('is React’s hook, and reports nothing, without a label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let dispatchStep: (step: number) => void = () => {};
    function Total() {
      const [total, dispatch] = useActionState((sum: number, step: number) => sum + step, 1);
      dispatchStep = dispatch;
      return <p>{total}</p>;
    }
    const { container } = render(<Total />);
    act(() => startTransition?.(() => dispatchStep(2)));
    await untilSent();

    expect(container.textContent).toBe('3');
    expect(sentEvents(requests)).toEqual([]);
  });

  itWithActions('hands out a stable dispatch of its own, and React’s isPending', async () => {
    const dispatches: unknown[] = [];
    const pending: boolean[] = [];
    let dispatchStep: (step: number) => void = () => {};
    function Total() {
      const [total, dispatch, isPending] = useActionState(
        (sum: number, step: number) => sum + step,
        0,
        { identify: 'Total' },
      );
      dispatches.push(dispatch);
      pending.push(isPending);
      dispatchStep = dispatch;
      return <p>{total}</p>;
    }
    render(<Total />);
    act(() => startTransition?.(() => dispatchStep(1)));

    expect(new Set(dispatches).size).toBe(1);
    expect(pending).toEqual([false, true, false]);
  });

  itWithActions('calls the action once for each dispatch, in StrictMode too', async () => {
    const calls: number[] = [];
    let dispatchStep: (step: number) => void = () => {};
    function Total() {
      const [total, dispatch] = useActionState(
        (sum: number, step: number) => {
          calls.push(step);
          return sum + step;
        },
        0,
        { identify: 'Total' },
      );
      dispatchStep = dispatch;
      return <p>{total}</p>;
    }
    render(
      <React.StrictMode>
        <Total />
      </React.StrictMode>,
    );
    act(() => startTransition?.(() => dispatchStep(1)));
    act(() => startTransition?.(() => dispatchStep(2)));

    expect(calls).toEqual([1, 2]);
  });

  itWithActions('runs the action function of the last commit, as React does', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let dispatchStep: (step: number) => void = () => {};
    function Total(props: { factor: number }) {
      const [total, dispatch] = useActionState(
        (sum: number, step: number) => sum + step * props.factor,
        0,
        { identify: 'Total' },
      );
      dispatchStep = dispatch;
      return <p>{total}</p>;
    }
    const { rerender } = render(<Total factor={1} />);
    rerender(<Total factor={10} />);
    act(() => dispatchStep(2));
    await untilSent();

    expect(reportsSent(requests)).toEqual([
      { value: { state: 0, isPending: false }, action: undefined },
      { value: { state: 20, isPending: false }, action: 2 },
    ]);
  });

  it.skipIf(hasActions)('throws what calling React’s missing hook throws, before React 19', () => {
    function Total() {
      useActionState((sum: number) => sum, 0, { identify: 'Total' });
      return null;
    }

    expect(() => silenceErrorReports(() => render(<Total />))).toThrow(TypeError);
  });
});

/**
 * A Server Function as React's client for server references makes it while a server
 * renders: `$$FORM_ACTION` says what the form posts, and `bind` keeps it.
 */
function createServerFunction(): (previous: string, form: FormData) => Promise<string> {
  const serverFunction = async (previous: string) => previous;
  Object.defineProperties(serverFunction, {
    $$FORM_ACTION: {
      value: () => ({ name: '$ACTION_ID_signUp', method: 'POST', encType: 'multipart/form-data' }),
    },
    bind: {
      value: () => {
        const bound = async () => {};
        Object.defineProperty(bound, '$$FORM_ACTION', {
          value: () => ({
            name: '$ACTION_ID_signUp',
            method: 'POST',
            encType: 'multipart/form-data',
          }),
        });
        return bound;
      },
    },
  });
  return serverFunction;
}

describe('useActionState on a server', () => {
  itWithActions(
    'renders a Server Function’s form as React does, with the permalink, so it posts before hydration',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const signUp = createServerFunction();
      function Labelled() {
        const [message, submit] = useActionState(signUp, 'Hello', '/sign-up', {
          identify: 'Sign-up',
        });
        return <form action={submit}>{message}</form>;
      }
      function Plain() {
        const [message, submit] = useActionState(signUp, 'Hello', '/sign-up');
        return <form action={submit}>{message}</form>;
      }
      const html = renderToString(<Labelled />);
      await untilSent();

      expect(html).toBe(renderToString(<Plain />));
      expect(html).toContain('action="/sign-up"');
      expect(html).toContain('$ACTION_ID_signUp');
      expect(sentEvents(requests)).toEqual([]);
    },
  );

  itWithActions('renders an action of the app’s own to a string, reporting nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Total() {
      const [total, dispatch] = useActionState((sum: number, step: number) => sum + step, 7, {
        identify: 'Total',
      });
      return <button onClick={() => dispatch(1)}>{total}</button>;
    }
    const html = renderToString(<Total />);
    await untilSent();

    expect(html).toContain('7');
    expect(sentEvents(requests)).toEqual([]);
  });
});
