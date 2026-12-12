// "How to Debug React Applications With Claude Code and MCP": the cart's regression test run
// before and after the fix, and two troubleshooting cases against the server (a filter that leaves
// the event out, a store changed in place), played by a script: no model takes part in these. The
// article's session itself was a real Claude Code session, recorded by hand in the article's
// `recorded/` folder; the `recorded` run makes no call and only writes those transcripts as text the
// article's modules can import in Node, Vite and esbuild alike (`recorded.json`), and the parts the
// article quotes from them.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/debug-react-with-claude-code-and-mcp';
const recorded = 'docs/.vitepress/theme/blog/articles/debug-react-with-claude-code-and-mcp/recorded';
const inRecipe = (path) => join(repoRoot, folder, path);

export const libraries = ['zustand', 'react', 'react-dom'];

export const runs = [
  { name: 'testBefore', app: `${folder}/app-before/cartStore.spec.ts` },
  { name: 'testAfter', app: `${folder}/app-after/cartStore.spec.ts` },
  { name: 'trouble', app: `${folder}/inPlace.ts` },
  { name: 'recorded', app: `${recorded}/transcript-before.md` },
];

/** The blocks of a recorded transcript: each `> tool args` line with the lines that follow it. */
function blocksOf(text) {
  const blocks = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('> ')) blocks.push({ call: line, lines: [] });
    else if (line.startsWith('## ') || line.startsWith('# ')) blocks.push({ call: '', lines: [] });
    else if (blocks.length > 0 && line.trim() !== '') blocks[blocks.length - 1].lines.push(line);
  }
  return blocks;
}

/** A recorded call and its answer as the article prints them: the call lines, then the answer. */
function quoted(blocks, from, to) {
  const lines = [];
  for (const block of blocks.slice(from, to)) {
    if (block.call === '') continue;
    if (lines.length > 0 && block.call.includes('left_click')) lines.push('');
    lines.push(block.call, ...block.lines);
  }
  return `${lines.join('\n')}\n`;
}

const QUOTED_STATUS = ['connected', 'app', 'cursor', 'eventsHeld', 'errorEvents', 'labels'];

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  if (record.name === 'recorded') {
    const before = readFileSync(join(repoRoot, recorded, 'transcript-before.md'), 'utf8');
    const after = readFileSync(join(repoRoot, recorded, 'transcript-after.md'), 'utf8');
    const beforeBlocks = blocksOf(before);
    const afterBlocks = blocksOf(after);
    const statusBlock = beforeBlocks.find((block) => block.call.includes('status'));
    const status = JSON.parse(statusBlock.lines.join(''));
    const trimmed = Object.fromEntries(QUOTED_STATUS.map((key) => [key, status[key]]));
    const firstPage = beforeBlocks.find((block) => block.call.includes('read_page'));
    const clicks = beforeBlocks.findIndex((block) => block.call.includes('left_click'));
    const lastPage = beforeBlocks.findIndex((block, index) => index > clicks && block.call.includes('read_page'));
    const lastClick = afterBlocks.findLastIndex((block) => block.call.includes('left_click'));
    const reading = before.slice(before.indexOf('## What the session concluded')).split('\n').slice(1).join('\n').trim();
    const statusJson = JSON.stringify(trimmed).replace(',"labels"', ',\n "labels"');
    return {
      'recorded.json': `${JSON.stringify({ before, after }, null, 2)}\n`,
      'recorded-page.txt': `${firstPage.lines.join('\n')}\n`,
      'recorded-status.json': `${statusJson}\n`,
      'recorded-clicks.txt': quoted(beforeBlocks, clicks, lastPage),
      'recorded-read.txt': quoted(beforeBlocks, lastPage, beforeBlocks.length),
      'recorded-reading.txt': `${reading}\n`,
      'recorded-after.txt': quoted(afterBlocks, lastClick, afterBlocks.length),
    };
  }
  if (record.name === 'testBefore') {
    const assertion = record.screen.find((line) => / !== /.test(line)) ?? '';
    return { 'test-before.txt': `${assertion.trim()}\n` };
  }
  return {};
}

/** A regression test run with Node's own runner, as a reader runs it: what it printed is the screen. */
function runTests(spec) {
  const result = spawnSync(process.execPath, ['--import', './node-jsx.mjs', '--test', '--test-reporter=spec', spec.replace(`${folder}/`, '')], {
    cwd: inRecipe('.'),
    encoding: 'utf8',
  });
  // A failure's stack names this machine's folders and Node's internals: it is left out
  for (const line of result.stdout.trimEnd().split('\n')) if (!/^\s+at /.test(line)) console.log(line);
}

export async function drive(session) {
  const run = runs.find((candidate) => candidate.name === process.argv[3]);
  if (run.name === 'recorded') return;
  if (run.app.endsWith('.spec.ts')) {
    runTests(run.app);
    return;
  }
  await import(pathToFileURL(inRecipe('node-jsx.mjs')).href);
  const { rocketStateMcp } = await import('rocket-state/adapters');
  rocketStateMcp.enable({ name: 'Orbit Supply', port: session.port });
  const { cart } = await import(pathToFileURL(join(repoRoot, run.app)).href);
  await session.settle();
  const status = await session.call('status');

  session.say('The app acts, but the call waits for a label the app does not have');
  cart.getState().add('fuel-cell');
  await session.call('wait_for_event', { since: status.cursor, label: 'Checkout', timeoutMs: 1000 });

  session.say('A store changed in place: set() is given the very same object back');
  const afterAdd = await session.call('status');
  cart.getState().addInPlace('helmet');
  await session.settle(800);
  await session.call('wait_for_event', { since: afterAdd.cursor, timeoutMs: 1000 });
  await session.call('get_state', { path: 'Cart.items' });
  session.say('The next write that makes a new object carries what was changed in place');
  cart.getState().add('antenna');
  await session.call('wait_for_event', { since: afterAdd.cursor, detail: 'changes', settleMs: 200 });
  rocketStateMcp.disable();
}
