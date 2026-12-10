/**
 * `<Show>` and `<Switch>`: conditional rendering that follows a pod.
 *
 * The gap it fills: Legend-State ships `<Show>`, `<Switch>` and friends. Rocket State
 * ships one building block, `<Satellite>`, and these are a few lines on top of it.
 *
 * Both re-render only when the answer changes (a `<Show>` when its condition flips,
 * a `<Switch>` when another case is chosen), never the component they sit in.
 */
import type { ReactNode } from 'react';
import type { PodSource } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

const read = <Value,>(source: PodSource<Value>): Value =>
  typeof source === 'function' ? source() : source.get();

// #region snippet
export interface ShowProps {
  /** A pod, or a function that reads pods. Shown while it is truthy. */
  when: PodSource<unknown>;
  fallback?: ReactNode;
  /** A function is called only while shown: use one when the content reads what `when` guards. */
  children: ReactNode | (() => ReactNode);
}

export function Show({ when, fallback = null, children }: ShowProps) {
  const isShown = usePodValue(() => Boolean(read(when)));
  if (!isShown) {
    return <>{fallback}</>;
  }
  return <>{typeof children === 'function' ? children() : children}</>;
}

export interface SwitchProps<Value extends string | number> {
  value: PodSource<Value>;
  /** What to render for each value; `default` for any other. */
  children: Partial<Record<Value | 'default', () => ReactNode>>;
}

export function Switch<Value extends string | number>({ value, children }: SwitchProps<Value>) {
  const current = usePodValue(() => read(value));
  const render = children[current] ?? children.default;
  return <>{render === undefined ? null : render()}</>;
}
// #endregion snippet
