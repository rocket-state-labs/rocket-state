/**
 * The parts of XState and of XState Store this adapter uses, typed by their shape: it
 * imports neither library. (An actor's and a store's `getSnapshot` is read with a string
 * in brackets, and is not named in these types: it is among the names the build shortens)
 */

/** An event, as XState and XState Store hand it over: an object with a `type`. */
export interface XStateEvent {
  readonly type: string;
  readonly [field: string]: unknown;
}

/**
 * What XState and XState Store tell an inspector. Every field the adapter reads is
 * optional, since each release sends its own set: `@xstate.event` (an event on its way
 * to `actorRef`, sent by `sourceRef`), `@xstate.snapshot` (the snapshot that `event`
 * left), `@xstate.transition` (both at once, in XState 6 and XState Store 4),
 * `@xstate.actor`, and the ones the adapter does not read.
 */
export interface XStateInspectionEvent {
  readonly type: string;
  readonly actorRef?: unknown;
  readonly sourceRef?: unknown;
  readonly event?: unknown;
  readonly snapshot?: unknown;
  readonly rootId?: unknown;
}

/** An inspection observer, as `inspect` takes one: an object with a `next` method. */
export interface XStateInspectionObserver {
  next(inspectionEvent: XStateInspectionEvent): void;
}

/** The actor system of an XState actor: `actor.system`. */
export interface XStateSystem {
  /**
   * From XState 5.14.0 on it returns `{ unsubscribe }`; before, nothing, and the observer
   * cannot be removed.
   */
  inspect(observer: XStateInspectionObserver): unknown;
}

/**
 * The part of an XState actor this adapter uses: every actor of XState 5 has it, one made
 * with `createActor()` and the one `useActorRef()` / `useMachine()` of `@xstate/react` make.
 */
export interface XStateActor {
  readonly id: string;
  readonly sessionId: string;
  readonly system: XStateSystem;
}

/**
 * What the agent is shown of an actor: plain data built from its snapshot. Each field is
 * there only when the snapshot has it.
 */
export interface XStateActorState {
  /** The state value of a machine: `'cart'`, `{ payment: 'charging' }`. */
  readonly value?: unknown;
  /** `active`, `done`, `error` or `stopped`. */
  readonly status?: string;
  readonly context?: unknown;
  /** The tags of the active states, when there are any. */
  readonly tags?: readonly string[];
  /**
   * The event types the active states have transitions for, before any guard is asked.
   * Read from an internal field of the snapshot: absent where that field is not there.
   */
  readonly handles?: readonly string[];
  readonly output?: unknown;
  readonly error?: unknown;
  /** The input of an actor that is not a machine (a promise, a callback). */
  readonly input?: unknown;
  /** A child's source, when it is named by a string (`invoke: { src: 'charge' }`). */
  readonly src?: string;
  /** The actor's children, by their ids, each shown the same way. */
  readonly children?: Readonly<Record<string, XStateActorState>>;
  /** How many children are left out: past the fiftieth, or below the fifth level. */
  readonly childrenNotShown?: number;
}

export interface ReportXStateOptions<State> {
  /** The name the MCP server shows the actor or store under, as a pod's `identify` is. */
  identify: string;
  /**
   * What the agent is shown, from what would be shown without it: for leaving out what
   * is large or must not leave the app. A report it throws for is not made.
   */
  select?: ((state: State) => unknown) | undefined;
  /**
   * `true` for an event that is not to be named (a pointer move, an event that carries a
   * secret): a change it made is reported without it (the actor that sent it is still
   * named), and if it changed nothing it is not reported at all. An event it throws for
   * is named.
   */
  ignoreEvent?: ((event: XStateEvent) => boolean) | undefined;
}

/** The options of `reportXStateActor()` and `xstateInspector()`. */
export type ReportXStateActorOptions = ReportXStateOptions<XStateActorState>;
