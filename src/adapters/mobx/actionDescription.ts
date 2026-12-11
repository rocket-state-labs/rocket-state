import { isObservable, toJS } from 'mobx';

/** Which call of a `flow` a step belongs to (MobX's run id), and which step it is. */
export interface FlowStep {
  run: number;
  /** `init` (the call), `0`, `1`, ... (the part after that many `yield`s), or `cancel`. */
  step: number | 'init' | 'cancel';
}

/** What the report of a change says of the action that made it. */
export interface ActionDescription {
  /** The action's name; for a step of a `flow`, the flow's name. */
  type: string;
  /** Its arguments (for a step of a `flow`, those of the call), where they are plain data. */
  args?: unknown[];
  flow?: FlowStep;
  /** The reactions of the app that wrote observable state as the action ended. */
  via?: string[];
}

/** An action as the spy announced it, read for its report. */
export interface ActionStart {
  /** The action's name; for a step of a `flow`, the flow's name. */
  name: string;
  /** Its arguments; for a step of a `flow`, those of the call, where they are known. */
  actionArguments: unknown[];
  flow: FlowStep | undefined;
}

/**
 * What a development build of MobX (6.0.0 to 7) names each step of a `flow`:
 * `load - runid: 3 - yield 1`. The call itself is `init` (it makes the generator and runs
 * none of its body, so it never writes); `yield 0` runs the body up to the first `yield`,
 * `yield 1` from there to the next, and so on; `cancel` is the cancelling of the call.
 * MobX hands `init` the arguments of the call, and every later step the value the last
 * `yield` resolved to, which is no argument of the app's. A production build of MobX
 * names a step by the flow alone, but has no spy, so no action reaches a report there.
 */
const FLOW_STEP_NAME = /^(.*) - runid: (\d+) - (init|cancel|yield (\d+))$/;

/**
 * How many calls of flows the arguments are kept of. MobX says nowhere that a call has
 * ended (only `cancel` does), so the oldest is let go past this many.
 */
const FLOW_CALLS_KEPT = 100;

/** The arguments of the latest calls of flows, by run id, oldest first. */
let flowCallArguments = new Map<number, unknown[]>();

/** Lets go of the arguments of every call of a flow (the spy is no longer listened to). */
export function forgetFlowCalls(): void {
  flowCallArguments = new Map();
}

/**
 * Reads an action the spy announced: a step of a `flow` is read as the flow's name, the
 * step, and the arguments of its call, which are kept from its `init` until it is
 * cancelled or a hundred later calls have started. Any other name is read as it is.
 */
export function readActionStart(name: string, actionArguments: unknown[]): ActionStart {
  const flowStep = FLOW_STEP_NAME.exec(name);
  if (flowStep === null) {
    return { name, actionArguments, flow: undefined };
  }
  const run = Number(flowStep[2]);
  const step = flowStep[4] === undefined ? (flowStep[3] as 'init' | 'cancel') : Number(flowStep[4]);
  if (step === 'init') {
    flowCallArguments.set(run, actionArguments);
    if (flowCallArguments.size > FLOW_CALLS_KEPT) {
      flowCallArguments.delete(flowCallArguments.keys().next().value as number);
    }
  }
  const callArguments = flowCallArguments.get(run) ?? [];
  if (step === 'cancel') {
    flowCallArguments.delete(run);
  }
  return { name: flowStep[1], actionArguments: callArguments, flow: { run, step } };
}

/** A plain object, a plain array, or not an object at all: what is safe to report as it is. */
export function isPlainData(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return true;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * The arguments of an action as plain data: an observable is copied with `toJS`. `undefined`
 * when one of them is something else (a class instance, a DOM or React event, a node of
 * the page): walking such a thing could cost more than the change it made, or never end.
 */
function describeArguments(actionArguments: unknown[]): unknown[] | undefined {
  const plainArguments: unknown[] = [];
  for (const argument of actionArguments) {
    if (isObservable(argument)) {
      // (MobX counts a reaction, an atom and a computed value as observable too, which
      // `toJS` cannot copy: `reaction()` hands its effect the reaction)
      try {
        plainArguments.push(toJS(argument));
      } catch {
        return undefined;
      }
    } else if (isPlainData(argument)) {
      plainArguments.push(argument);
    } else {
      return undefined;
    }
  }
  return plainArguments;
}

/**
 * An action as the report of a change names it: `{ type: 'addItem', args: ['tea'] }`, with
 * no `args` when it was given none or ones that are not plain data. A step of a `flow` is
 * named by the flow, with the arguments of the call, and the call and the step beside
 * them: `{ type: 'load', args: [7], flow: { run: 3, step: 1 } }`.
 */
export function describeAction(
  actionStart: ActionStart,
  reactionsThatWrote: readonly string[],
): ActionDescription {
  const description: ActionDescription = { type: actionStart.name };
  const plainArguments = describeArguments(actionStart.actionArguments);
  if (plainArguments !== undefined && plainArguments.length > 0) {
    description.args = plainArguments;
  }
  if (actionStart.flow !== undefined) {
    description.flow = actionStart.flow;
  }
  if (reactionsThatWrote.length > 0) {
    // (A copy: the list goes on growing while the action's reactions run)
    description.via = reactionsThatWrote.slice();
  }
  return description;
}
