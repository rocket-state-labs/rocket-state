/**
 * A component that follows whatever it reads.
 *
 * The gap it fills: with MobX you wrap a component in `observer()`, and with Valtio
 * you call `useSnapshot()`; either way the component re-renders for exactly what its
 * body happened to read. In Rocket State a `.get()` in a plain component body
 * subscribes to nothing: you say what to follow with `usePodValue` or `<Satellite>`.
 *
 * `observer(Component)` gives the first style back. The component's body runs
 * inside a `<Satellite>`, so every `.get()` in it is tracked.
 */
import type { ReactNode } from 'react';
import { Satellite } from 'rocket-state/react';

// #region snippet
export function observer<Props extends object>(Component: (props: Props) => ReactNode) {
  function Observed(props: Props) {
    // Called as a function, not rendered as an element: its reads happen inside the
    // Satellite, which re-renders it when one of the pods it read changes
    return <Satellite>{() => Component(props)}</Satellite>;
  }
  Observed.displayName = `observer(${Component.name || 'Component'})`;
  return Observed;
}
// #endregion snippet
