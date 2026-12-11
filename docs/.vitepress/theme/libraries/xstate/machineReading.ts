/**
 * What the drawing of the stage's machine shows, worked out from the events an agent reads of
 * the session (`list_events` with `detail: "changes"`, as the stage's worker hands them over):
 * the state the actor is in, the step the last event took, and the invoked charge. Nothing is
 * read from the actor itself: the drawing is the session's, as the agent would draw it.
 */
import { chartStateOf, INITIAL_STATE, type ChartStateId } from './checkoutChart';

export type StepKind =
  /** The label's first event: the actor as it was connected. */
  | 'start'
  /** `Checkout.value` changed: the event took a transition. */
  | 'transition'
  /** Something else changed, the state did not: a transition inside the state. */
  | 'inner'
  /** Nothing changed, and the state handles the type: a guard refused it. */
  | 'refused'
  /** Nothing changed, and the state does not handle the type. */
  | 'unhandled'
  /** The actor no longer runs: the event carries `notProcessed`. */
  | 'notProcessed';

export interface MachineStep {
  /** Counts the steps, so that a step like the one before still moves the drawing. */
  beat: number;
  kind: StepKind;
  eventType: string;
  origin: string | undefined;
  from: ChartStateId | undefined;
  to: ChartStateId | undefined;
  /** The paths it changed, without the label: `context.total`. */
  changed: string[];
  notProcessed: string | undefined;
}

export type ChildStatus = 'none' | 'active' | 'done' | 'error' | 'stopped';

interface ReadEvent {
  id?: unknown;
  action?: { type?: unknown; notProcessed?: unknown };
  origin?: unknown;
  ended?: unknown;
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

/** What the drawing shows: the state, the status, the invoked charge and the last step. */
export interface MachineReading {
  current: ChartStateId;
  status: string;
  child: ChildStatus;
  step: MachineStep | undefined;
}

export function createEmptyReading(): MachineReading {
  return { current: INITIAL_STATE, status: 'active', child: 'none', step: undefined };
}

/**
 * The function that takes every message the stage's worker posts, and writes what it reads into
 * `reading` (a page hands a reactive object, so that the drawing follows). `label` is the
 * actor's label, `rootId` the root actor's id: the origin of what it sends its children.
 */
export function createMachineReading(
  label: string,
  rootId: string,
  reading: MachineReading = createEmptyReading(),
) {
  let lastSeenId = 0;
  let beat = 0;

  function reset(): void {
    reading.current = INITIAL_STATE;
    reading.status = 'active';
    reading.child = 'none';
    reading.step = undefined;
    lastSeenId = 0;
  }

  /** The child's own events (its start, its promise settling, its stop) move only its pill. */
  function readChildEvent(eventType: string, origin: unknown): boolean {
    const childStatuses: Record<string, ChildStatus> = {
      'xstate.promise.resolve': 'done',
      'xstate.promise.reject': 'error',
      'xstate.stop': 'stopped',
    };
    if (eventType === 'xstate.init' && origin === rootId) {
      reading.child = 'active';
      return true;
    }
    if (childStatuses[eventType] !== undefined) {
      reading.child = childStatuses[eventType];
      return true;
    }
    return false;
  }

  function readEvent(event: ReadEvent): void {
    const changes = event.changes ?? [];
    if (event.ended === true) {
      return;
    }
    const whole = changes.find((change) => change.path === label);
    if (event.action === undefined && whole !== undefined) {
      const value = whole.after as { value?: ChartStateId; status?: string };
      reading.current = value.value ?? INITIAL_STATE;
      reading.status = value.status ?? 'active';
      beat += 1;
      reading.step = {
        beat,
        kind: 'start',
        eventType: '',
        origin: undefined,
        from: undefined,
        to: reading.current,
        changed: [],
        notProcessed: undefined,
      };
      return;
    }
    const eventType = String(event.action?.type ?? '');
    if (readChildEvent(eventType, event.origin)) {
      return;
    }
    const valueChange = changes.find((change) => change.path === `${label}.value`);
    const statusChange = changes.find((change) => change.path === `${label}.status`);
    const from = reading.current;
    let kind: StepKind;
    if (typeof event.action?.notProcessed === 'string') {
      kind = 'notProcessed';
    } else if (valueChange !== undefined) {
      kind = 'transition';
      reading.current = valueChange.after as ChartStateId;
    } else if (changes.length > 0) {
      kind = 'inner';
    } else {
      kind = chartStateOf(from)?.handles.includes(eventType) === true ? 'refused' : 'unhandled';
    }
    if (statusChange !== undefined) {
      reading.status = String(statusChange.after);
    }
    beat += 1;
    reading.step = {
      beat,
      kind,
      eventType,
      origin: typeof event.origin === 'string' ? event.origin : undefined,
      from,
      to: reading.current,
      changed: changes.map((change) => change.path.slice(label.length + 1)),
      notProcessed: typeof event.action?.notProcessed === 'string' ? event.action.notProcessed : undefined,
    };
  }

  /** Takes what the worker posts: a stage that starts again starts the drawing again. */
  function receive(message: { kind: string; events?: ReadEvent[] }): void {
    if (message.kind === 'ready') {
      reset();
      return;
    }
    if (message.kind !== 'read' || message.events === undefined) {
      return;
    }
    for (const event of message.events) {
      const id = Number(event.id);
      if (id > lastSeenId) {
        lastSeenId = id;
        readEvent(event);
      }
    }
  }

  return { reading, receive };
}
