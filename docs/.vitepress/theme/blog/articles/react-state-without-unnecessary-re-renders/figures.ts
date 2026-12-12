import { ALL, CAPTURE, countAt, MEMO_CHILDREN, SETUPS, type Setup } from './story.ts';

/**
 * The figures of "React State Management Without Unnecessary Re-Renders": every count its tables
 * and sentences print, read from the capture. A figure's name is its setup and its step:
 * `<Fact name="rerenders.contextPlainToggle" />`.
 */
const STEP_WORDS = ['Toggle', 'Title', 'Theme', 'Finish', 'Shell', 'Provider'];
const camel = (setup: Setup) => setup.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

const perStep = Object.fromEntries(
  SETUPS.flatMap((setup) => STEP_WORDS.map((word, step) => [`${camel(setup)}${word}`, String(countAt(ALL, setup, step).total)])),
);
const shellWithMemo = Object.fromEntries(
  SETUPS.map((setup) => [`${camel(setup)}ShellMemo`, String(countAt(MEMO_CHILDREN, setup, 4).total)]),
);

const leavesShell = countAt(ALL, 'rocket-leaves', 4).counts;

/** The figures the article's sentences and tables read. */
export const FACTS: Record<string, string> = {
  ...perStep,
  ...shellWithMemo,
  results: String(ALL.length),
  zustand: CAPTURE.capturedWith.libraries.zustand,
  rowsPlainToggle: String(countAt(ALL, 'context-plain', 0).counts['Row fn runs']),
  rowsMemoToggle: String(countAt(ALL, 'context-memo', 0).counts['Row fn runs']),
  rowsMemoFinish: String(countAt(ALL, 'context-memo', 3).counts['Row fn runs']),
  leavesShellChildren: String(leavesShell.Header + leavesShell.TodoList + leavesShell.ThemeBadge),
  leavesShellRows: String(leavesShell['Row fn runs']),
  leavesShellLeaves: String(leavesShell['Checkbox leaf'] + leavesShell['Title leaf']),
};
