/**
 * A replay of an agent at work on one library's app, for `<HubAgentReplay>`: written as steps
 * in the order they happen (the developer asks, the agent calls a tool, the store reports, the
 * agent answers), and turned here into cues on one clock, each step taking its time. A library
 * writes its script in its own folder (`theme/libraries/<id>/<id>Replay.ts`).
 *
 * What a step shows must be what the real server and adapter return: copy a result's rows from
 * a real call (`npx rocket-state mcp`, or the adapter's tests), never write one from memory.
 */
import type { EventRow, RichText, ToolItem } from '../../landing/scene/scenarios';

/** What the replay's stage holds, and what a step may change of it. */
export interface ReplayCard {
  /**
   * What the app on screen shows, one line: `Cart badge`, `0`. A short value is drawn as a
   * badge; a longer one (more than a few characters: a sentence, a list) as text that wraps,
   * and `form` says which when the length does not.
   */
  screen: { name: string; value: string; form?: 'badge' | 'text' };
  /** The store's label and the path the card shows (`Shop.cart.count`), with its value. */
  store: { path: string; value: string };
}

export type ReplayStep =
  /** The developer types a prompt and sends it. */
  | { kind: 'prompt'; text: string }
  /** The agent calls a tool; `rows` are what it returned, `say` what it says of it. */
  | {
      kind: 'tool';
      server: ToolItem['server'];
      call: string;
      detail?: string;
      rows?: EventRow[];
      say?: RichText;
    }
  /**
   * The store reports: its value on the card, the action, the event's `origin` (where the change
   * came from: `persist`, `reset`, a component), a mark (`changedInPlace`), and what the screen
   * shows after it. The event lands in the session.
   */
  | {
      kind: 'report';
      value: string;
      action?: string;
      origin?: string;
      flag?: string;
      screen?: string;
      /**
       * The label the report is of, when it is another than the script's (`Quantity:fuel-cell#2`,
       * a second member of a Jotai family), and the path the card shows for it: the card then
       * shows that label, until a report names another.
       */
      label?: string;
      path?: string;
    }
  /** The dev server swaps the edited code in: the store starts again from its first state. */
  | { kind: 'reload' }
  | { kind: 'say'; parts: RichText }
  | { kind: 'pause'; milliseconds: number };

export interface AgentReplayScript {
  /** The id in `LIBRARIES`. */
  library: string;
  /** The source of the store's events, as the server names it: `redux`. */
  source: string;
  label: string;
  appName: string;
  taskName: string;
  assistant: 'claude' | 'chatgpt';
  assistantName: string;
  card: ReplayCard;
  /**
   * How many events the session holds before the first step: every store a session is told of
   * as it starts reports once, so one per label the app reports (1 when not given).
   */
  reportsHeldAtStart?: number;
  steps: ReplayStep[];
  caption: { title: string; text: string };
  /** The whole replay in words, for a screen reader. */
  description: string;
}

/** What a cue can do to the stage. The stage implements it; a cue never touches the page. */
export interface ReplayStage {
  setPrompt(text: string): void;
  sendPrompt(text: string): void;
  startTool(id: string, server: ToolItem['server'], call: string, detail: string): void;
  finishTool(id: string): void;
  showResult(id: string, rows: EventRow[]): void;
  say(id: string, parts: RichText): void;
  report(change: {
    value: string;
    action?: string;
    origin?: string;
    flag?: string;
    screen?: string;
    label?: string;
    path?: string;
  }): void;
  holdEvent(): void;
  reload(): void;
  finishTurn(): void;
}

export interface ReplayCue {
  at: number;
  run(stage: ReplayStage): void;
}

/** Milliseconds a report takes down its wire; the event is held as it arrives. */
export const WIRE_MILLISECONDS = 640;
const MILLISECONDS_PER_PROMPT_LETTER = 24;
const TOOL_MILLISECONDS = 800;
const READING_MILLISECONDS = 700;
const SAYING_MILLISECONDS = 1400;
/** How long the finished session stays on screen before it starts again. */
const RESTING_MILLISECONDS = 4200;

/** The steps as cues on one clock, and how long the whole replay lasts. */
export function createReplayCues(steps: readonly ReplayStep[]): { cues: ReplayCue[]; duration: number } {
  const cues: ReplayCue[] = [];
  const at = (time: number, run: ReplayCue['run']): void => {
    cues.push({ at: time, run });
  };
  let time = 500;

  steps.forEach((step, index) => {
    const id = `step-${index}`;
    if (step.kind === 'prompt') {
      for (let length = 1; length <= step.text.length; length += 1) {
        const textSoFar = step.text.slice(0, length);
        at(time + length * MILLISECONDS_PER_PROMPT_LETTER, (stage) => stage.setPrompt(textSoFar));
      }
      time += step.text.length * MILLISECONDS_PER_PROMPT_LETTER + 320;
      at(time, (stage) => stage.sendPrompt(step.text));
      time += 900;
      return;
    }
    if (step.kind === 'tool') {
      at(time, (stage) => stage.startTool(id, step.server, step.call, step.detail ?? ''));
      time += TOOL_MILLISECONDS;
      at(time, (stage) => stage.finishTool(id));
      if (step.rows !== undefined) {
        const rows = step.rows;
        at(time, (stage) => stage.showResult(`${id}-result`, rows));
        time += READING_MILLISECONDS + rows.length * 300;
      }
      if (step.say !== undefined) {
        const parts = step.say;
        at(time, (stage) => stage.say(`${id}-say`, parts));
        time += SAYING_MILLISECONDS;
      }
      time += 200;
      return;
    }
    if (step.kind === 'report') {
      at(time, (stage) => stage.report(step));
      at(time + WIRE_MILLISECONDS, (stage) => stage.holdEvent());
      time += 420;
      return;
    }
    if (step.kind === 'reload') {
      at(time, (stage) => stage.reload());
      time += 600;
      return;
    }
    if (step.kind === 'say') {
      at(time, (stage) => stage.say(id, step.parts));
      time += SAYING_MILLISECONDS;
      return;
    }
    time += step.milliseconds;
  });

  at(time, (stage) => stage.finishTurn());
  return { cues: cues.sort((first, second) => first.at - second.at), duration: time + RESTING_MILLISECONDS };
}
