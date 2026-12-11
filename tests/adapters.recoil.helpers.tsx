'use no memo';
// (The React Compiler run leaves this file as written: what it compiles imports
// `react/compiler-runtime`, which would be React 19's, and Recoil runs on React 18 here)

/**
 * What the Recoil adapter's test files share. Imported after each file's mocks, so its
 * `react` and `recoil` are the React 18 and the Recoil that `adapters.recoil.react18.ts`
 * loaded.
 */
import * as React from 'react';
import { useRecoilCallback, useRecoilValue, type RecoilValueReadOnly } from 'recoil';
import { ReportRecoilState, type ReportRecoilStateProps } from '../src/adapters/recoil';
import { sentEvents } from './helpers/mcpRequests';
import type { RecoilOnReact18 } from './adapters.recoil.react18';

export function createRecoilHarness(reactOn18: RecoilOnReact18) {
  // Tells React 18 that updates are wrapped in `act()`, so it does not warn
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

  function act(work: () => void): void {
    reactOn18.React.act(work);
  }

  /** What every test mounted, unmounted by `unmountAll()` in `afterEach`. */
  const unmounts: Array<() => void> = [];

  function render(element: React.ReactElement) {
    const container = document.createElement('div');
    const root = reactOn18.createRoot(container);
    act(() => root.render(element));
    const unmount = () => act(() => root.unmount());
    unmounts.push(unmount);
    return { container, rerender: (next: React.ReactElement) => act(() => root.render(next)) };
  }

  function unmountAll(): void {
    unmounts.splice(0).forEach((unmount) => unmount());
  }

  /**
   * Whether the Recoil under test is `version` or a later release. The adapter works from
   * Recoil 0.0.11, and these tests run on every release from there: a few things that
   * Recoil itself does differently in older releases are asked here.
   */
  function isRecoilAtLeast(version: string): boolean {
    const installedParts = reactOn18.recoilVersion.split('.').map(Number);
    const wantedParts = version.split('.').map(Number);
    const firstDifference = installedParts.findIndex((part, index) => part !== wantedParts[index]);
    return firstDifference === -1 || installedParts[firstDifference] > wantedParts[firstDifference];
  }

  /** A root with a reporter, a component reading `nodes`, and a way to write to it. */
  function renderRoot(
    nodes: ReadonlyArray<RecoilValueReadOnly<unknown>>,
    props: ReportRecoilStateProps = {},
  ) {
    let writeToRoot: WriteToRoot = () => {};
    const rendered = render(
      <RecoilRoot>
        <ReportRecoilState {...props} />
        <Reads nodes={nodes} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>,
    );
    const write = (work: (tools: RecoilWrite) => void) => act(() => writeToRoot(work));
    return Object.assign(write, rendered);
  }

  const { RecoilRoot } = reactOn18.Recoil;
  return { act, render, unmountAll, isRecoilAtLeast, renderRoot };
}

export function Read({ node }: { node: RecoilValueReadOnly<unknown> }) {
  return <>{JSON.stringify(useRecoilValue(node))}</>;
}

/** Reads nodes, as the components of an app do: Recoil knows of a node once it is read. */
export function Reads({ nodes }: { nodes: ReadonlyArray<RecoilValueReadOnly<unknown>> }) {
  return (
    <>
      {nodes.map((node) => (
        <Read key={node.key} node={node} />
      ))}
    </>
  );
}

export type RecoilWrite = Parameters<Parameters<typeof useRecoilCallback>[0]>[0];
export type WriteToRoot = (work: (tools: RecoilWrite) => void) => void;

/** Hands the test a function that writes to the root it is rendered in. */
export function Writer({ onWrite }: { onWrite: (write: WriteToRoot) => void }) {
  const write = useRecoilCallback(
    (tools) => (work: (tools: RecoilWrite) => void) => work(tools),
    [],
  );
  React.useEffect(() => {
    onWrite(write);
  }, [onWrite, write]);
  return null;
}

/** What `sentValues` shows for the event that told the server a label ended. */
export const ENDED = Symbol('the label ended');

/** Every event as `[label, value]`, or `[label, ENDED]` for the ending of a label. */
export function sentValues(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests).map((event) => [
    event.identify,
    'ended' in event ? ENDED : event.value,
  ]);
}

/**
 * What the events sent so far leave each label holding, the last event of each winning,
 * and a label whose last event ended it left out.
 */
export function reportedState(requests: Parameters<typeof sentEvents>[0]) {
  const state: Record<string, unknown> = {};
  for (const [label, value] of sentValues(requests)) {
    delete state[label as string];
    if (value !== ENDED) {
      state[label as string] = value;
    }
  }
  return state;
}
