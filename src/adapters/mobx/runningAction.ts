import { _getGlobalState, Reaction, spy } from 'mobx';
import {
  describeAction,
  forgetFlowCalls,
  readActionStart,
  type ActionDescription,
  type ActionStart,
} from './actionDescription';
import { listenToReactionErrors } from './reactionErrors';

type SpyEvent = Parameters<Parameters<typeof spy>[0]>[0];
/** What the spy announces as starting: an action, or a reaction tracking what it reads. */
type RunStart = Extract<SpyEvent, { type: 'action' | 'reaction' }>;

/** An action or a reaction MobX's spy has announced as started and not yet as ended. */
interface OpenRun {
  /** How many batches MobX was in as it announced the run. */
  batchDepth: number;
  /** What it announced: the name, and for an action its arguments. */
  spyEvent: RunStart;
  /** For an action, what its report says of it (read as it starts: see `readActionStart`). */
  actionStart: ActionStart | undefined;
}

/**
 * The actions and reactions MobX's spy has started and not yet ended, outermost first.
 * MobX names the action a change belongs to nowhere else, so the adapter keeps this list
 * while it watches an observable for a session.
 */
let openRuns: OpenRun[] = [];

/**
 * The reactions of the app that wrote observable state while the outermost open action
 * ran, in the order they first wrote. Names only: nothing of the app is kept.
 */
let reactionsThatWrote: string[] = [];

/** A write of observable state: not a computed value computed again, nor an observable made. */
function isWrite(spyEvent: SpyEvent): boolean {
  return (
    'observableKind' in spyEvent &&
    spyEvent.observableKind !== 'computed' &&
    spyEvent.type !== 'create'
  );
}

/**
 * `true` for the run of a reaction: an `autorun` (or the one `when` makes) tracking its
 * function, or the action `reaction()` runs its effect as, which MobX hands the reaction
 * as the last argument.
 */
function isRunOfReaction(spyEvent: RunStart): boolean {
  return (
    spyEvent.type === 'reaction' ||
    spyEvent.arguments[spyEvent.arguments.length - 1] instanceof Reaction
  );
}

/**
 * Notes the reaction a write came through, when an action is the outermost run: the
 * outermost reaction inside it. (The effect of a `reaction()` with a `delay` runs on its
 * own, as the outermost action: that one is the action, not what it came through)
 */
function noteReactionThatWrote(): void {
  if (openRuns[0]?.spyEvent.type !== 'action') {
    return;
  }
  const reactionName = openRuns.find(
    (openRun, index) => index > 0 && isRunOfReaction(openRun.spyEvent),
  )?.spyEvent.name;
  if (reactionName !== undefined && !reactionsThatWrote.includes(reactionName)) {
    reactionsThatWrote.push(reactionName);
  }
}

/**
 * Keeps `openRuns` in step with MobX by its batch depth, so that no throw can put it
 * out of step. MobX announces an action at some depth, runs the action's body at least
 * one batch deeper, and announces the action's end back at its own depth. So whatever
 * MobX announces at an action's depth or a shallower one, the action's body is over:
 * that is the action's end, or comes after an end a throw kept MobX from announcing.
 * (Matching ends to starts went out of step for good: a listener of `observe` that
 * throws inside a write leaves the write's end unannounced, and the action's end was
 * then taken for the write's.) The reactions MobX runs as the outermost action ends run
 * a batch deeper too, and see it open, as the report of a change needs; a reaction
 * tracks what it reads a batch deeper than it is announced at, as an action does.
 */
function hearSpyEvent(spyEvent: SpyEvent): void {
  // (MobX 6 and 7 keep the depth there; no public function says it)
  const batchDepth = _getGlobalState().inBatch;
  openRuns = openRuns.filter((openRun) => openRun.batchDepth < batchDepth);
  if (spyEvent.type === 'action' || spyEvent.type === 'reaction') {
    if (openRuns.length === 0) {
      reactionsThatWrote = [];
    }
    openRuns.push({
      batchDepth,
      spyEvent,
      actionStart:
        spyEvent.type === 'action' ? readActionStart(spyEvent.name, spyEvent.arguments) : undefined,
    });
  } else if (isWrite(spyEvent)) {
    noteReactionThatWrote();
  }
}

let reportsListening = 0;
/** Set while `reportsListening` is above zero. */
let stopSpying: () => void;
let stopListeningToReactionErrors: () => void;

/**
 * Listens to MobX's spy, for an observable watched for a session, and returns the
 * function that stops it (call it once). A spy listener makes MobX describe every
 * action and every write, so the last one to stop removes it. In a production build of
 * MobX the spy is a no-op (MobX says so in the console), and reports carry no action.
 * The errors of the app's reactions are listened to for as long (`reactionErrors.ts`).
 */
export function listenToActions(): () => void {
  reportsListening += 1;
  if (reportsListening === 1) {
    stopSpying = spy(hearSpyEvent);
    stopListeningToReactionErrors = listenToReactionErrors();
  }
  return () => {
    reportsListening -= 1;
    if (reportsListening === 0) {
      stopSpying();
      stopListeningToReactionErrors();
      // (Nothing open now will be announced as ended to this listener, and the
      // arguments of an action are the app's objects, which are not to be kept)
      openRuns = [];
      reactionsThatWrote = [];
      forgetFlowCalls();
    }
  };
}

/**
 * The outermost action that is running, as the report of a change names it
 * (`describeAction`), with the reactions of the app that wrote observable state as it
 * ended, so far. `undefined` outside any action.
 */
export function describeRunningAction(): ActionDescription | undefined {
  const outermostAction = openRuns[0]?.actionStart;
  if (outermostAction === undefined) {
    return undefined;
  }
  return describeAction(outermostAction, reactionsThatWrote);
}
