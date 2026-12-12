import capture from './captured/capture.json' with { type: 'json' };
import type { Capture, CapturedEvent, CapturedRun } from '../capture.ts';

/**
 * The story of "How to Debug React Applications With OpenAI Codex", as its capture tells it: the
 * product list with the store before the fix (`investigation`) and after it (`fixed`), clicked in
 * jsdom by a script; the filters' tests against each store; TypeScript on the store with the bug;
 * and Codex CLI's own `codex mcp add` and `codex mcp get` against a scratch home. No Codex session
 * was run. The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const { investigation: INVESTIGATION, fixed: FIXED, testBefore: TEST_BEFORE, testAfter: TEST_AFTER, tsc: TSC, codex: CODEX } = CAPTURE.runs;

interface Wait {
  events: CapturedEvent[];
  timedOut: boolean;
}

/** The results of one tool's calls in a run, in order. */
export function resultsOf<Result>(run: CapturedRun, tool: string): Result[] {
  return run.calls.filter((call) => call.tool === tool).map((call) => call.result as Result);
}

/** The products the page listed at a moment (`Fuel`, `In stock only`). */
export function listedAfter(run: CapturedRun, moment: string): string[] {
  const line = run.screen.find((candidate) => candidate.startsWith(`page after ${moment}: `)) ?? '';
  return JSON.parse(line.replace(`page after ${moment}: `, '') || '[]') as string[];
}

/** A list as a sentence names it: `the Fuel cell, the Heat shield and the Flight suit`. */
export function inWordsList(names: string[]): string {
  const named = names.map((name) => `the ${name}`);
  if (named.length < 2) return named.join('');
  return `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`;
}

/** The lines a run printed between two of its own headings (`# config.toml`). */
export function section(run: CapturedRun, heading: string): string[] {
  const start = run.screen.indexOf(`# ${heading}`);
  if (start < 0) return [];
  const rest = run.screen.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('# '));
  return end < 0 ? rest : rest.slice(0, end);
}

/** A test run's tests, each with whether it passed, and its counts. */
export function testsOf(run: CapturedRun): { tests: Array<{ name: string; passed: boolean }>; pass: string; fail: string } {
  const summary = run.screen.findIndex((line) => line.startsWith('ℹ tests'));
  const tests = run.screen
    .slice(0, summary)
    .filter((line) => /^ {2}[✔✖] /.test(line))
    .map((line) => ({ name: line.trim().slice(2).replace(/ \([\d.]+ms\)$/, ''), passed: line.trim().startsWith('✔') }));
  const count = (word: string) => (run.screen.find((line) => line.startsWith(`ℹ ${word} `)) ?? '').replace(/^ℹ /, '');
  return { tests, pass: count('pass'), fail: count('fail') };
}

export const [CATEGORY_WAIT, TICK_WAIT] = resultsOf<Wait>(INVESTIGATION, 'wait_for_event');
export const [CATEGORY_EVENT] = CATEGORY_WAIT.events;
export const [TICK_EVENT] = TICK_WAIT.events;
export const [FIXED_TICK] = resultsOf<Wait>(FIXED, 'wait_for_event')[1].events;
export const [FILTERS_BEFORE] = resultsOf<{ state: Record<string, unknown> }>(INVESTIGATION, 'get_state');
export const [FILTERS_AFTER] = resultsOf<{ state: Record<string, unknown> }>(FIXED, 'get_state');
export const LISTED = {
  fuel: listedAfter(INVESTIGATION, 'Fuel'),
  ticked: listedAfter(INVESTIGATION, 'In stock only'),
  fixed: listedAfter(FIXED, 'In stock only'),
};

const codexVersion = (CODEX.screen[0] ?? '').replace(/^# codex-cli /, '');

/** The figures the article's sentences read (`<Fact name="codex.listedTicked" />`). */
export const FACTS: Record<string, string> = {
  codexVersion,
  release: CAPTURE.capturedWith.release,
  react: CAPTURE.capturedWith.libraries.react,
  zustand: CAPTURE.capturedWith.libraries.zustand,
  node: CAPTURE.capturedWith.node,
  typescript: CAPTURE.capturedWith.libraries.typescript,
  tscExit: (TSC.screen.find((line) => line.startsWith('exit ')) ?? '').replace('exit ', ''),
  listedFuel: inWordsList(LISTED.fuel),
  listedTicked: inWordsList(LISTED.ticked),
  listedFixed: inWordsList(LISTED.fixed),
};
