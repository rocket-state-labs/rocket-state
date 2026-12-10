import { handOut, type TrackableSource } from './tracking';
import type { InstrumentationSource } from './types';

/**
 * An object that carries a label: an options object such as `{ identify }`, or
 * what `labelFromHook` builds to name the hook that created the thing as well.
 */
export interface LabelHolder {
  readonly identify?: string;
  readonly source?: InstrumentationSource;
  /**
   * `true` while the component that made the thing is not on screen: React has not
   * committed it yet, or it has left. The DevTools bridge reports nothing for it
   * then. (React may render a component and never commit it; the pod such a render
   * made must not report under the label of the one that is on screen.)
   */
  isOffScreen?: boolean;
}

/**
 * A label as the engine carries it: the string the developer wrote, or an object
 * holding it. The engine never looks inside; it only passes the label on, and the
 * DevTools bridge ignores a holder whose `identify` turns out to be missing.
 */
export type InstrumentationLabel = string | LabelHolder;

/** Labels something a hook created, so DevTools names the hook and not the primitive beneath it. */
export function labelFromHook(
  source: InstrumentationSource,
  identify: string | undefined,
): LabelHolder | undefined {
  return identify === undefined ? undefined : { source, identify };
}

/**
 * Why a reaction ran: every pod it had read before this run, with the version it
 * saw then — or, for an `onChange` listener, the one pod it listens to.
 */
export type ReactionCause = ReadonlyMap<TrackableSource, number> | TrackableSource;

/**
 * Receives an event exactly as the engine emits it; the DevTools bridge turns it
 * into an `InstrumentationEvent`. Plain arguments rather than an object: property
 * names survive minification, and this call sits inside the size-limited core.
 */
export type InstrumentationListener = (
  source: InstrumentationSource,
  identify: InstrumentationLabel,
  cause: ReactionCause | undefined,
  value: unknown,
  action: unknown,
) => void;

/**
 * The single hook the DevTools bridge plugs into. While it is `undefined` (the
 * default) every emit below is one cheap comparison, so `rocket-state/devtools`
 * costs nothing unless `rocketStateReduxDevTools.enable()` is called.
 */
let instrumentationListener: InstrumentationListener | undefined;

export function setInstrumentationListener(listener: InstrumentationListener | undefined): void {
  instrumentationListener = listener;
}

/** Reports a labelled event (anything created with `{ identify }`) to the DevTools bridge. */
export function emitInstrumentationEvent(
  source: InstrumentationSource,
  identify: InstrumentationLabel,
  cause?: ReactionCause,
  value?: unknown,
  action?: unknown,
): void {
  if (instrumentationListener === undefined) {
    return;
  }
  // The listener may keep the value it is given (DevTools keeps every state)
  instrumentationListener(source, identify, cause, handOut(value), action);
}
