import { findPodNode } from '../handle';
import { emitInstrumentationEvent, type ReactionCause } from '../instrumentation';
import {
  haveDependenciesChanged,
  NO_DEPENDENCIES,
  queueSubscriber,
  runWithTracking,
  type ReadRecorder,
} from '../tracking';
import type { PodSource } from '../types';
import { readValueWhenHydrating } from './hydration';
import { ReactStore, readGet, subscribeTo } from './readerStore';

/** What `<Satellite>` renders: a pod, or a function reading pods. */
export type RenderSource<Result> = PodSource<Result>;

/**
 * The external store behind `<Satellite>`. (The rows of a `<Satellite.Each>` have
 * no store of their own: see `ListRow`.)
 *
 * Unlike `SelectorStore` it never runs user code outside of React's render. Its
 * snapshot is just a counter: when a pod read during a render changes, the counter
 * moves, React re-renders the component, and the render function runs again:
 * inside render, top-down.
 *
 * React may render a component and never commit that render (a transition that is
 * replaced, a component that suspends). So a render only ever adds to what the
 * tracker is attached to: the pods the screen was rendered from stay attached, and
 * the screen keeps updating, whatever a later render read instead. The pods no render
 * needs any more are let go of when React commits a render that did not read them.
 *
 * All fields are assigned in the constructor, in the same order, so every
 * instance shares one hidden class.
 */
export class RenderTracker extends ReactStore {
  // (`dependencies`: every pod read by a render since the last one React committed,
  // with the version last read. `subscribeStore` is replaced by a new function whenever a
  // render read fewer pods than the tracker is attached to: React then subscribes
  // again when it commits that render, which is the moment the pods it did not read
  // can be let go of.)
  /** Records what the render in progress reads. */
  private readonly latestRender: ReadRecorder;
  renderVersion: number;
  /** A change was reported to React and the resulting render has not happened yet. */
  needsRender: boolean;
  /** A stable function identity, as `useSyncExternalStore` requires. */
  readonly getSnapshot: () => number;
  /**
   * What the pods read before the first change since the last report were, while a
   * labelled render waits for a commit to report it (see `connectStore`).
   */
  pendingCause: ReactionCause | undefined;
  /** The label and the value of the latest render: at a commit, those of the render React committed. */
  private reportLabel: string | undefined;
  private reportValue: unknown;

  constructor() {
    super(undefined);
    this.latestRender = { dependencies: NO_DEPENDENCIES, isSubscribed: false };
    this.renderVersion = 0;
    this.needsRender = false;
    // (Moves the counter first: see `detectChange`.) Asked of what the latest render
    // read, not of everything the tracker is attached to: React reads this right after
    // a render, and a pod that render no longer read, attached until React commits it,
    // may have changed in the launch that caused the render. That is no change of what
    // was rendered: counted here, it would be taken by this very render, `needsRender`
    // would stay set with no render to come, and the next change would tell nobody.
    this.getSnapshot = () => {
      detectChange(this, this.latestRender);
      return this.renderVersion;
    };
    this.pendingCause = undefined;
    this.reportLabel = undefined;
    this.reportValue = undefined;
  }

  /** Called from the component's render: evaluates the source and records what it read. */
  renderTracked<Result>(source: RenderSource<Result>, identify: string | undefined): Result {
    const isUpdate = this.needsRender;
    this.needsRender = false;
    const latestRender = this.latestRender;
    // Kept for the DevTools report: which of the pods read by the last render changed
    const previousDependencies = latestRender.dependencies;
    // (Not left for `runWithTracking` to compare with: nothing is detached in a render)
    latestRender.dependencies = NO_DEPENDENCIES;
    try {
      // (A render function's output is JSX, not state: only the label is reported)
      const isFunction = typeof source === 'function';
      const value = isFunction
        ? runWithTracking(latestRender, source)
        : // (A pod is read through its node, a pod look-alike through its own `.get()`)
          (runWithTracking(latestRender, readGet, findPodNode(source) ?? source) as Result);
      this.reportLabel = identify;
      this.reportValue = isFunction ? undefined : value;
      if (isUpdate && identify !== undefined && this.pendingCause === undefined) {
        // The first change since the last report: what the screen had read until then.
        // (A copy: once React is subscribed, this map is the one this render's reads go
        // into.) It is reported from the commit, never from here: a render React does
        // not commit (one that suspends, under another label) must not be seen. The
        // commit is where React subscribes again, to the function it is given now, so
        // an unlabelled `<Satellite>` pays nothing for this. (`<StrictMode>` renders
        // twice, and its second render is no update.)
        this.pendingCause = new Map(previousDependencies);
        this.subscribeStore = subscribeTo(this);
      }
      return value;
    } finally {
      // Also for a render function that threw: what it read up to there is still read,
      // and is added to what the tracker is attached to
      const renderDependencies = latestRender.dependencies;
      if (this.isSubscribed) {
        const dependencies = this.dependencies;
        for (const [source, versionRead] of renderDependencies) {
          if (!dependencies.has(source)) {
            // (Read a moment ago, so a computed pod is up to date as a subscriber attaches)
            source.addSubscriber(this);
          }
          dependencies.set(source, versionRead);
        }
        if (dependencies.size !== renderDependencies.size) {
          // This render read fewer pods than are attached: when it is committed, React
          // must come back for them to be let go of
          this.subscribeStore = subscribeTo(this);
        }
      } else {
        // Attached to nothing yet: what this render read is all there is to look at
        this.dependencies = renderDependencies;
      }
    }
  }

  /** A pod read by a render was updated: tell React once the launch closes. */
  onDependencyChanged(): void {
    queueSubscriber(this);
  }

  run(): void {
    if (this.isSubscribed && detectChange(this, this)) {
      this.onStoreChange?.();
    }
  }

  /**
   * React calls this once it has committed a render, and before it renders again:
   * the latest render is the one on screen, and what it read is all that is needed.
   */
  override connectStore(onStoreChange: () => void): () => void {
    // (The render after this one records into a map of its own, so this one is the
    // tracker's to add to)
    this.dependencies = this.latestRender.dependencies;
    const disconnect = super.connectStore(onStoreChange);
    // A render a change caused is committed: reported under the label it has, if any
    const cause = this.pendingCause;
    this.pendingCause = undefined;
    if (cause !== undefined && this.reportLabel !== undefined) {
      emitInstrumentationEvent('Satellite', this.reportLabel, cause, this.reportValue);
    }
    return disconnect;
  }
}

/**
 * Moves the tracker's counter at most once per render, when a pod `reader` read has
 * changed. Checking in `getSnapshot` as well as in `run()` catches changes made
 * between a render and React's subscription.
 */
function detectChange(tracker: RenderTracker, reader: ReadRecorder): boolean {
  if (tracker.needsRender || !haveDependenciesChanged(reader)) {
    return false;
  }
  tracker.needsRender = true;
  tracker.renderVersion += 1;
  return true;
}

/**
 * For a render with which React hydrates server HTML: what the source gives for the
 * values the pods held when that HTML was made (see `hydration.ts`). Called after
 * React has taken this render's snapshot. `readCurrentValue` gives what the source
 * gave this render for the values of now, or throws what it threw.
 */
export function readTrackerWhenHydrating<Result>(
  tracker: RenderTracker,
  source: RenderSource<Result>,
  readCurrentValue: () => Result,
): Result {
  const valueOnServer = readValueWhenHydrating(tracker, source, readCurrentValue);
  let isCurrentValue = false;
  try {
    isCurrentValue = Object.is(valueOnServer, readCurrentValue());
  } catch {
    // The source fails for the values of now: the render after this one meets that
  }
  if (!isCurrentValue && !tracker.needsRender) {
    // The HTML shows an older value, and so does this render. The counter moves, so
    // that React renders the current value right after it has hydrated this one.
    tracker.needsRender = true;
    tracker.renderVersion += 1;
  }
  return valueOnServer;
}
