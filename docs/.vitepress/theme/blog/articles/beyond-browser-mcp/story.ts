import recorded from './recorded/transcript.json' with { type: 'json' };
import type { CapturedEvent } from '../capture.ts';

/**
 * The story of "Beyond Browser MCP", as the session it shows recorded it: a Claude Code session
 * (desktop app) clicked through the gift shop with its built-in browser tools and read the state
 * with the Rocket State MCP server, once on the page with the bug (steps 1 to 4) and once on the
 * fixed page (steps 5 to 8). A model chose every call, so no command can capture it again: the
 * transcript was recorded from the session by hand and is kept unedited in `recorded/`
 * (`transcript.md`, and the same text as one JSON string, `transcript.json`, which Node and the
 * site can both import; the recipe's test holds the two equal). Everything the page draws of the
 * session is read from it here.
 */
const transcript = recorded.text;

export interface StateCall {
  tool: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface SessionStep {
  number: number;
  /** What the browser tool did, as the transcript names it: `left_click button "Save gift note"`. */
  browser: string[];
  /** Each page the browser tool read in this step, as its lines. */
  pages: string[][];
  calls: StateCall[];
}

/** The transcript's steps, in order, each with its browser actions, its page readings and its state calls. */
export function stepsOf(text: string): SessionStep[] {
  const steps: SessionStep[] = [];
  const lines = text.split('\n');
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const heading = /^### Step (\d+)/.exec(line);
    if (heading !== null) steps.push({ number: Number(heading[1]), browser: [], pages: [], calls: [] });
    const step = steps[steps.length - 1];
    if (step !== undefined && line.startsWith('> browser: ')) step.browser.push(line.slice('> browser: '.length));
    if (step !== undefined && line.startsWith('> rocket-state: ')) {
      const [, tool, args] = /^> rocket-state: (\S+) (.*)$/.exec(line) ?? [];
      let next = index + 1;
      while (lines[next]?.trim() === '' || lines[next]?.startsWith('> ')) next += 1;
      step.calls.push({ tool, args: JSON.parse(args) as Record<string, unknown>, result: JSON.parse(lines[next]) as Record<string, unknown> });
      index = next;
    }
    if (step !== undefined && line === 'main') {
      const page: string[] = [];
      while (index < lines.length && lines[index].trim() !== '') page.push(lines[index++]);
      step.pages.push(page);
      continue;
    }
    index += 1;
  }
  return steps;
}

export const STEPS = stepsOf(transcript);
export const stepNumbered = (number: number): SessionStep => {
  const found = STEPS.find((step) => step.number === number);
  if (found === undefined) throw new Error(`The transcript has no step ${number}`);
  return found;
};

/** The one call of a tool in a step. */
export function callIn(number: number, tool: string): StateCall {
  const found = stepNumbered(number).calls.find((call) => call.tool === tool);
  if (found === undefined) throw new Error(`Step ${number} made no ${tool} call`);
  return found;
}

/** A page reading's line for an element: `generic "Items: 1"`, `status "Gift note saved"`. */
export function pageLine(page: string[], role: string): string {
  return (page.find((line) => line.trim().startsWith(role)) ?? '').trim();
}

/** The text of a page line: `Items: 1` from `generic "Items: 1"`; empty for a bare `status`. */
export function textOf(line: string): string {
  return /"([^"]*)"/.exec(line)?.[1] ?? '';
}

export const BEFORE_PAGE = stepNumbered(1).pages[0];
export const STATUS = callIn(1, 'status').result as { connected: boolean; app: string; cursor: string; labels: Array<Record<string, unknown>> };
export const ADDED = (callIn(2, 'wait_for_event').result as { events: CapturedEvent[] }).events[0];
export const AFTER_ADD_PAGE = stepNumbered(2).pages[0];
export const SAVED_PAGE = stepNumbered(3).pages[0];
export const SAVE_WAIT = callIn(3, 'wait_for_event');
export const BUG_STATE = (callIn(4, 'get_state').result as { state: Record<string, unknown> }).state;
export const FIXED_SAVED_PAGE = stepNumbered(7).pages[0];
export const FIXED_EVENT = (callIn(7, 'wait_for_event').result as { events: CapturedEvent[] }).events[0];
export const FIXED_STATE = (callIn(8, 'get_state').result as { state: Record<string, unknown> }).state;

/** The model's own reading after step 4, as the transcript records it. */
export const MODELS_READING = (() => {
  const start = transcript.indexOf("The model's reading, in its words: ");
  const end = transcript.indexOf('\n\n', start);
  return transcript.slice(start + "The model's reading, in its words: ".length, end).replace(/\s*\n\s*/g, ' ');
})();

/** The figures the article's sentences read (`<Fact name="browser.addedMs" />`). */
export const FACTS: Record<string, string> = {
  addedMs: String(ADDED.msSinceSessionStart),
  saveTimeoutMs: String(SAVE_WAIT.args.timeoutMs ?? ''),
  itemsBefore: textOf(pageLine(BEFORE_PAGE, 'generic')),
  itemsAfter: textOf(pageLine(AFTER_ADD_PAGE, 'generic')),
};
