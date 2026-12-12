// "How to Stop Your AI Coding Agent From Breaking Working Features": a Zustand cart in four versions
// (before the coupon change, after it, after the fix, and a control broken on purpose). The run
// `tests` runs the same test file in each and counts the change; each other run replays one
// interaction (`baseline` or `coupon`) on one version and makes the calls an agent makes around it.
// A script plays the user and the agent: no model takes part.
const folder = 'recipes/blog/stop-your-ai-agent-from-breaking-working-features/capture';

export const libraries = ['zustand'];

export const runs = ['tests', 'baseline-before', 'baseline-after', 'baseline-fixed', 'baseline-control', 'coupon-after', 'coupon-fixed'].map(
  (name) => ({ name, app: `${folder}/${name}.mjs` }),
);

const show = (value) => (value === undefined ? '(none)' : JSON.stringify(value));

/** A replay's events, one line each, without the ids and times that change on every run. */
function eventLines(record) {
  const { events } = record.calls.find((call) => call.tool === 'wait_for_event').result;
  return events.map(({ action, changes = [] }) => {
    const what = changes.map(({ path, before, after }) => `${path} ${show(before)} -> ${show(after)}`);
    return `${action?.type ?? '(no action)'}: ${what.join('; ') || '(no changes)'}`;
  });
}

/** The lines of a diff of two event files: every line that differs, the old with -, the new with +. */
function diffLines(oldLines, newLines) {
  const removed = oldLines.filter((line) => !newLines.includes(line)).map((line) => `-${line}`);
  const added = newLines.filter((line) => !oldLines.includes(line)).map((line) => `+${line}`);
  return [...removed, ...added];
}

// The runs' snippets are written in the order of `runs`, so a later run can be compared with an earlier one
const linesOf = new Map();

export function snippets(record) {
  if (record.name === 'tests') {
    const failure = (version) => {
      const start = record.screen.indexOf(`# tests in ${version}`);
      return record.screen.slice(start).find((line) => /AssertionError .*after \[/.test(line))?.trim() ?? '';
    };
    // A diff as the article shows it: its hunks without git's headers, `...` where lines are left out
    const diff = (from, to) => {
      const start = record.screen.indexOf(`# git diff ${from} ${to}`);
      const end = record.screen.findIndex((line, index) => index > start && line.startsWith('# '));
      const body = record.screen.slice(start + 1, end).filter((line) => !/^(diff --git|index |--- |\+\+\+ )/.test(line));
      const lines = body.map((line) => (line.startsWith('@@') ? ' ...' : line)).filter((line) => line !== '');
      return `${(lines[0] === ' ...' ? lines.slice(1) : lines).join('\n')}\n`;
    };
    return {
      'invariant-failure.txt': `${failure('after').replace(/^AssertionError \[ERR_ASSERTION\]/, 'AssertionError')}\n`,
      'coupon-change.diff': diff('before', 'after'),
      'fix.diff': diff('after', 'fixed'),
    };
  }
  const lines = eventLines(record);
  linesOf.set(record.name, lines);
  const files = { [`events-${record.name}.txt`]: `${lines.join('\n')}\n` };
  if (record.name === 'baseline-after') {
    const difference = diffLines(linesOf.get('baseline-before'), lines);
    files['diff-baseline-before-after.txt'] = ['$ diff events-baseline-before.txt events-baseline-after.txt', ...difference, '$', ''].join('\n');
  }
  if (record.name === 'baseline-control') {
    files['diff-baseline-before-control.diff'] = `${diffLines(linesOf.get('baseline-before'), lines).join('\n')}\n`;
  }
  if (record.name === 'coupon-after') {
    const { events } = record.calls.find((call) => call.tool === 'wait_for_event').result;
    files['coupon-after-last-event.json'] = `${JSON.stringify(events[events.length - 1], null, 2)}\n`;
  }
  return files;
}

export async function drive(session, startApp) {
  const scene = await startApp();
  await scene.play(session);
}
