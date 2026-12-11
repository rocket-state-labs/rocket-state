'use no memo';
// (The React Compiler run leaves this file as written: what it compiles imports
// `react/compiler-runtime`, which would be React 19's, and Recoil runs on React 18 here)

import { describe, it, expect, vi, afterEach } from 'vitest';
import * as React from 'react';
import {
  atom,
  selector,
  RecoilRoot,
  useRecoilValueLoadable,
  type RecoilValueReadOnly,
} from 'recoil';
import { rocketStateMcp } from '../src/adapters';
import { ReportRecoilState } from '../src/adapters/recoil';
import { captureRequests, untilSent } from './helpers/mcpRequests';
import {
  createRecoilHarness,
  Reads,
  sentValues,
  Writer,
  type WriteToRoot,
} from './adapters.recoil.helpers';

/**
 * The selectors on a Recoil that names no component subscribed to a node: before 0.5.0
 * the reporter does not use `useGetRecoilValueInfo_UNSTABLE` (Recoil 0.2.0 to 0.4.0 keep
 * the subscription of a component that unmounted), and tells which release it is by the
 * export 0.5.0 added, `useRecoilRefresher_UNSTABLE`. Here the Recoil under test is handed
 * to the adapter without that export, whatever its release.
 */
const reactOn18 = await vi.hoisted(async () =>
  (await import('./adapters.recoil.react18')).loadRecoilOnReact18(),
);
vi.mock('react', () => ({ ...reactOn18.React, default: reactOn18.React }));
vi.mock('recoil', () => {
  const { useRecoilRefresher_UNSTABLE: _addedIn050, ...recoilBefore050 } = reactOn18.Recoil;
  return recoilBefore050;
});

const { act, render, unmountAll, isRecoilAtLeast, renderRoot } = createRecoilHarness(reactOn18);

afterEach(() => {
  unmountAll();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

const untilLookedAt = async () => {
  await untilSent();
  await untilSent();
};

const priceAtom = atom({ key: 'price', default: 10 });
const doubledSelector = selector({ key: 'doubled', get: ({ get }) => get(priceAtom) * 2 });

function ReadsLoadable({ node }: { node: RecoilValueReadOnly<unknown> }) {
  useRecoilValueLoadable(node);
  return null;
}

describe('<ReportRecoilState selectors /> on a Recoil that names no component', () => {
  it('reports a selector a component reads with the value it rendered', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([doubledSelector], { selectors: true });
    await untilLookedAt();
    write(({ set }) => set(priceAtom, 4));
    await untilLookedAt();

    expect(sentValues(requests).filter(([label]) => label === 'doubled')).toEqual([
      ['doubled', 20],
      ['doubled', 8],
    ]);
  });

  it('takes a selector out once nothing reads it and what it read changed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let writeToRoot: WriteToRoot = () => {};
    const app = (withDoubled: boolean) => (
      <RecoilRoot>
        <ReportRecoilState selectors />
        <Reads nodes={withDoubled ? [doubledSelector] : [priceAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>
    );
    const { rerender } = render(app(true));
    await untilLookedAt();
    rerender(app(false));
    act(() => writeToRoot(({ set }) => set(priceAtom, 3)));
    await untilLookedAt();

    expect(sentValues(requests).filter(([label]) => label === 'doubled')).toEqual([
      ['doubled', 20],
      ['doubled', { __type: 'Undefined' }],
    ]);
  });

  // (Before 0.2.0 Recoil keeps a selector that is loading, and it is shown as one)
  it.skipIf(!isRecoilAtLeast('0.2.0'))(
    'shows nothing of a selector while it loads, and its value as it settles',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let deliver: (value: string) => void = () => {};
      const answer = new Promise<string>((resolve) => (deliver = resolve));
      const replySelector = selector({ key: 'reply', get: () => answer });
      render(
        <RecoilRoot>
          <ReportRecoilState selectors />
          <ReadsLoadable node={replySelector} />
        </RecoilRoot>,
      );
      await untilLookedAt();
      expect(sentValues(requests)).toEqual([]);

      await reactOn18.React.act(async () => deliver('hello'));

      await vi.waitFor(() => expect(sentValues(requests)).toEqual([['reply', 'hello']]));
    },
  );
});
