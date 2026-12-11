import * as React from 'react';
import type { ReportedHookOptions } from './hookOptions';
import { useSetterCalls, type Setter } from './setterCalls';
import { useCommittedReport } from './useCommittedReport';

/**
 * React's `useState`, which also reports the state it holds to the MCP session
 * (`npx rocket-state mcp`) when it is given a label:
 * `const [items, setItems] = useState<Item[]>([], { identify: 'Cart items' })`.
 *
 * The state is reported as each commit shows it (when the component mounts, then after
 * every commit that changed it), never from a render React did not commit. Unmounting
 * ends it: the server is told the label ended. Without the label it is React's hook,
 * returns React's very setter and reports nothing; give the label on every render of a
 * component or on none, as the hooks it calls must be the same on every render.
 *
 * With the label it returns React's state and, in place of React's setter, a stable
 * function of the adapter's (the same for the life of the component, as React's is; the
 * `react-hooks/exhaustive-deps` lint rule knows it as stable by the hook's name), which
 * calls React's once, at once, in render too.
 *
 * React names no cause for a change, and no action is listed. The report has an origin
 * where React can say who made the call: the component that created the element whose
 * handler made the call, as React's owner stack names it (`captureOwnerStack()`); in
 * development, on React 19.1 and later, while a session is on. A setter handed down to
 * `AddButton`, which renders `<button onClick={...}>`, gives `AddButton`; a `<Button>`
 * component that renders the `<button>` gives `Button`. There is none after an `await`,
 * in a timer, in a form action, during a render, or in an effect (the owner stack names
 * the component that rendered the effect's component there, which did not make the call).
 * When calls from several components land in one commit, the origin names each once, in
 * the order of their first call (`AddButton, Sidebar`). The calls named are those since
 * the component's last commit: a call after which React leaves the state as it was, and
 * commits nothing of the component, is named with its next commit. Reading the stack
 * costs a fraction of a microsecond per call, and only while a session is on.
 *
 * Inside a hidden `<Activity>` (React 19.2 and later), which cleans effects up, it reports
 * as if unmounted: the label ends while hidden and is live again when shown, with the
 * value shown then and no action.
 */
export function useState<State>(
  initialState: State | (() => State),
  options?: ReportedHookOptions,
): [State, React.Dispatch<React.SetStateAction<State>>];
export function useState<State = undefined>(): [
  State | undefined,
  React.Dispatch<React.SetStateAction<State | undefined>>,
];
export function useState<State>(
  initialState?: State | (() => State),
  options?: ReportedHookOptions,
): [State | undefined, React.Dispatch<React.SetStateAction<State | undefined>>] {
  const stateAndSetter = React.useState(initialState);
  if (options === undefined) {
    return stateAndSetter;
  }
  const [state, setter] = stateAndSetter;
  const [setterThatNotes, [, , , endCommit, nameCallers]] = useSetterCalls(setter as Setter);
  useCommittedReport('useState', options.identify, state, undefined, () => nameCallers(true));
  // (After the report: every commit forgets the calls, also one that changed nothing)
  React.useEffect(() => endCommit(false));
  return [state, setterThatNotes];
}
