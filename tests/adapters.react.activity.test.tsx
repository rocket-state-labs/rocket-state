import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useReducer, useState } from '../src/adapters/react';
import { captureRequests, sentEvents, untilSent, type SentRequest } from './helpers/mcpRequests';
import { labelsAndEndings } from './helpers/labelEndings';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * `<Activity mode="hidden">` (React 19.2 on) keeps a subtree and its state, and goes on
 * rendering it, but cleans its effects up as it hides it and sets them up again as it
 * shows it: to the hooks, which report from effects, hiding is an unmount and showing a
 * mount.
 */
interface ActivityProps {
  mode: 'visible' | 'hidden';
  children?: React.ReactNode;
}
const Activity = (React as unknown as { Activity?: React.ComponentType<ActivityProps> }).Activity;
const itWithActivity = it.skipIf(Activity === undefined);

/** The value and the action of every report sent, in order. */
function reportsSent(requests: SentRequest[]) {
  return sentEvents(requests).map(({ value, action }) => ({ value, action }));
}

afterEach(async () => {
  cleanup();
  // (An unmounted hook ends its report once the turn is over)
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

type CountAction = { type: 'add'; step: number };
const countReducer = (count: number, action: CountAction) => count + action.step;

/** A counter in a panel the test shows and hides. */
function createPanel() {
  const panel = { dispatch: (_action: CountAction) => {} };
  function Counter() {
    const [count, dispatch] = useReducer(countReducer, 0, { identify: 'Count' });
    panel.dispatch = dispatch;
    return <p>{count}</p>;
  }
  const Shown = Activity as React.ComponentType<ActivityProps>;
  const element = (mode: ActivityProps['mode']) => (
    <Shown mode={mode}>
      <Counter />
    </Shown>
  );
  return { panel, element };
}

describe('a hook inside a hidden <Activity>', () => {
  itWithActivity(
    'ends the label while hidden, and is live again when shown, with the value it shows then and none of the actions made meanwhile',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { panel, element } = createPanel();
      const { rerender, container } = render(element('visible'));
      act(() => panel.dispatch({ type: 'add', step: 1 }));
      rerender(element('hidden'));
      act(() => panel.dispatch({ type: 'add', step: 10 }));
      await untilSent();
      const labelsWhileHidden = labelsAndEndings(requests);
      const reportedWhileHidden = reportsSent(requests);
      rerender(element('visible'));
      await untilSent();

      expect(container.textContent).toBe('11');
      expect(labelsWhileHidden).toEqual(['Count', 'Count', 'Count ended']);
      expect(reportedWhileHidden.slice(0, 2)).toEqual([
        { value: 0, action: undefined },
        { value: 1, action: { type: 'add', step: 1 } },
      ]);
      expect(labelsAndEndings(requests).slice(3)).toEqual(['Count']);
      expect(reportsSent(requests).slice(3)).toEqual([{ value: 11, action: undefined }]);
    },
  );

  itWithActivity('is not told to a session that starts while it is hidden', async () => {
    const requests = captureRequests();
    const { element } = createPanel();
    const { rerender } = render(element('visible'));
    rerender(element('hidden'));
    await untilSent();
    rocketStateMcp.enable();
    await untilSent();
    const toldWhileHidden = reportsSent(requests);
    rerender(element('visible'));
    await untilSent();

    expect(toldWhileHidden).toEqual([]);
    expect(reportsSent(requests)).toEqual([{ value: 0, action: undefined }]);
  });

  itWithActivity('reports a hook mounted hidden only once it is first shown', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Draft() {
      const [text] = useState('hello', { identify: 'Draft' });
      return <p>{text}</p>;
    }
    const Shown = Activity as React.ComponentType<ActivityProps>;
    const { rerender } = render(
      <Shown mode="hidden">
        <Draft />
      </Shown>,
    );
    await untilSent();
    const reportedWhileHidden = sentEvents(requests).length;
    rerender(
      <Shown mode="visible">
        <Draft />
      </Shown>,
    );
    await untilSent();

    expect(reportedWhileHidden).toBe(0);
    expect(reportsSent(requests)).toEqual([{ value: 'hello', action: undefined }]);
  });
});
