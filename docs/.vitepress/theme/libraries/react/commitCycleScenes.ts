/**
 * What `<ReactCommitCycle>` draws: React's own life cycle (a trigger, a render, a commit, the
 * effects) for the cases a developer meets, and what the hooks of `rocket-state/adapters/react`
 * report at each. Each pass is one render React ran; a pass React threw away reaches no commit,
 * and no effect, and so reports nothing.
 *
 * Every event is what `npx rocket-state mcp` returned for the app the pass describes (React
 * 19.3, development build, a real server), copied from recorded runs; nothing here is written
 * from memory. The cases are those of the adapter's tests: `adapters.react.concurrent`,
 * `.activity`, `.test` (StrictMode, endings, numbered labels) and `.reducer`.
 */

/** One event as the agent reads it in a list, written as `<HubRow>` takes it. */
export interface CycleEvent {
  type: string;
  origin?: string;
  action?: string;
  changes?: string;
  flag?: string;
}

/** What became of a render. */
export type PassOutcome =
  /** React committed it: the screen shows it, and the effects run. */
  | 'committed'
  /** React threw it away: nothing on screen changed, no effect ran. */
  | 'thrown-away'
  /** React committed it into a hidden subtree: no effect runs there. */
  | 'hidden'
  /** Nothing to render: React kept the state it had. */
  | 'skipped';

export interface CyclePass {
  /** What started it: a click, a prop, data arriving. */
  trigger: string;
  /** What the render did. */
  render: string;
  outcome: PassOutcome;
  /** For a commit: what changed on screen. For a render thrown away: why. */
  commit: string;
  /** What the effects did; absent where none ran. */
  effect?: string;
  /** What the agent reads after it: nothing, for a pass that reached no effect. */
  events: CycleEvent[];
  /** Said where there are no events. */
  quiet?: string;
}

export interface CycleScene {
  id: string;
  /** The tab's name. */
  name: string;
  /** One sentence under the drawing. */
  caption: string;
  passes: CyclePass[];
}

export const CYCLE_SCENES: readonly CycleScene[] = [
  {
    id: 'click',
    name: 'A click',
    caption:
      'Two dispatches in one handler are one render and one commit: one event, with both actions in the order React applied them, and the component that dispatched them.',
    passes: [
      {
        trigger: '<AddButton> dispatches added, twice',
        render: 'cartReducer runs for each, in order',
        outcome: 'committed',
        commit: 'The cart shows two items',
        effect: "Each labelled hook's effect reports",
        events: [
          {
            type: 'useReducer/Cart',
            origin: 'AddButton',
            action: '{ batched: [{ type: "added", item: "fuel-cell" }, { type: "added", item: "antenna" }] }',
            changes: 'Cart[0] → "fuel-cell", Cart[1] → "antenna"',
          },
          { type: 'useMemo/Total', changes: 'Total 0 → 80' },
        ],
      },
      {
        trigger: 'setCoupon(code => code)',
        render: 'The same state: React renders nothing',
        outcome: 'skipped',
        commit: 'Nothing changes on screen',
        events: [],
        quiet: 'No event: the state is as it was',
      },
    ],
  },
  {
    id: 'strict',
    name: 'StrictMode',
    caption:
      "In development StrictMode renders twice, then cleans every effect up and sets it up again. The hooks report what was committed, once: one event per label, no ending, no second mount.",
    passes: [
      {
        trigger: 'The shop mounts in <StrictMode>',
        render: 'Rendered twice; React keeps one',
        outcome: 'committed',
        commit: 'The shop is on screen',
        effect: 'Set up, cleaned up, set up again',
        events: [
          { type: 'useReducer/Cart', changes: 'Cart → []' },
          { type: 'useState/Coupon', changes: 'Coupon → ""' },
          { type: 'useMemo/Total', changes: 'Total → 0' },
        ],
      },
    ],
  },
  {
    id: 'transition',
    name: 'A transition overtaken',
    caption:
      'A transition that suspends is thrown away, and an urgent update commits first. When the data arrives React applies the transition again, and the update after it: the event lists both.',
    passes: [
      {
        trigger: 'startTransition(() => dispatch(10))',
        render: 'Suspends: a child waits for data',
        outcome: 'thrown-away',
        commit: 'Thrown away: React keeps what is on screen',
        events: [],
        quiet: 'Nothing: no commit, no effect',
      },
      {
        trigger: 'dispatch(1), urgent',
        render: 'Applies 1 to the committed 0',
        outcome: 'committed',
        commit: 'The score shows 1',
        effect: 'The hook reports',
        events: [{ type: 'useReducer/Score', action: '1', changes: 'Score 0 → 1' }],
      },
      {
        trigger: 'The data arrives',
        render: 'Applies 10, then 1 again, from 0',
        outcome: 'committed',
        commit: 'The score shows 11',
        effect: 'The hook reports',
        events: [{ type: 'useReducer/Score', action: '{ batched: [10, 1] }', changes: 'Score 1 → 11' }],
      },
    ],
  },
  {
    id: 'suspense',
    name: 'Suspense',
    caption:
      'A component that suspends as it mounts has rendered, and holds a state, but nothing of it was committed. Its label appears when React commits it, with the value the screen shows.',
    passes: [
      {
        trigger: '<Profile> mounts inside <Suspense>',
        render: 'useState("Ada"), then it suspends',
        outcome: 'thrown-away',
        commit: 'Thrown away: the fallback is shown',
        events: [],
        quiet: 'Nothing: the label does not exist yet',
      },
      {
        trigger: 'The data arrives',
        render: 'Profile renders',
        outcome: 'committed',
        commit: 'Profile is on screen',
        effect: 'The hook connects its label',
        events: [{ type: 'useState/Profile', changes: 'Profile → "Ada"' }],
      },
    ],
  },
  {
    id: 'activity',
    name: 'A hidden <Activity>',
    caption:
      'Hiding an <Activity> keeps the state and goes on rendering, but cleans the effects up: the label ends. Shown again, it connects with the value it shows then, and no action.',
    passes: [
      {
        trigger: 'dispatch({ type: "add", step: 1 })',
        render: 'countReducer runs',
        outcome: 'committed',
        commit: 'The count shows 1',
        effect: 'The hook reports',
        events: [{ type: 'useReducer/Count', action: '{ type: "add", step: 1 }', changes: 'Count 0 → 1' }],
      },
      {
        trigger: '<Activity mode="hidden">',
        render: 'The subtree stays, with its state',
        outcome: 'committed',
        commit: 'The counter is hidden',
        effect: 'Cleaned up: the report ends',
        events: [{ type: 'useReducer/Count', flag: 'ended' }],
      },
      {
        trigger: 'dispatch({ type: "add", step: 10 })',
        render: 'React renders the hidden counter',
        outcome: 'hidden',
        commit: 'Committed, hidden',
        events: [],
        quiet: 'Nothing: no effect runs while hidden',
      },
      {
        trigger: '<Activity mode="visible">',
        render: 'The counter, as it was kept',
        outcome: 'committed',
        commit: 'The count shows 11',
        effect: 'Set up again: the label connects',
        events: [{ type: 'useReducer/Count', changes: 'Count → 11' }],
      },
    ],
  },
  {
    id: 'unmount',
    name: 'Rows that come and go',
    caption:
      'Each mounted row is a label of its own, numbered under one name. A row that unmounts ends its label after the turn, and the next row mounted under the name takes the bare label.',
    passes: [
      {
        trigger: 'Two <Row>s mount',
        render: 'useState(false) in each',
        outcome: 'committed',
        commit: 'Both rows are on screen',
        effect: 'Each hook connects',
        events: [
          { type: 'useState/Row', changes: 'Row → false' },
          { type: 'useState/Row#2', changes: 'Row#2 → false' },
        ],
      },
      {
        trigger: 'The first row is removed',
        render: 'The list renders one row',
        outcome: 'committed',
        commit: 'The row unmounts',
        effect: 'Cleaned up: it ends after the turn',
        events: [{ type: 'useState/Row', flag: 'ended' }],
      },
      {
        trigger: 'A new row is added',
        render: 'useState(false)',
        outcome: 'committed',
        commit: 'It mounts',
        effect: 'It takes the free label',
        events: [{ type: 'useState/Row', changes: 'Row → false' }],
      },
    ],
  },
];
