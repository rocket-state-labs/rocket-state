import type { DrawingData, VisualData } from '../../visuals/types.ts';
import { whoTalksToWhom } from '../../visuals/whoTalksToWhom.ts';
import { CODEX, FILTERS_AFTER, FILTERS_BEFORE, LISTED, section, TEST_AFTER, TEST_BEFORE, testsOf, TICK_EVENT } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="codex.tree" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';
const json = (value: unknown) => JSON.stringify(value);

const flow = whoTalksToWhom({ client: 'Codex', library: 'Zustand', store: 'Catalog' });

const config: DrawingData = {
  kind: 'drawing',
  component: 'CodexConfig',
  title: 'One command, one table',
  alt: 'A terminal showing the Codex command that adds the Rocket State server and the resulting configuration.',
  source: `Captured from Codex CLI (${(CODEX.screen[0] ?? '').replace(/^# /, '')}) against a scratch CODEX_HOME`,
  markdown: [
    '```bash',
    'codex mcp add rocket-state -- npx rocket-state mcp',
    ...section(CODEX, 'codex mcp add'),
    '```',
    '',
    '```toml',
    ...section(CODEX, 'config.toml'),
    '```',
    '',
    '```text',
    ...section(CODEX, 'codex mcp get'),
    '```',
  ].join('\n'),
  steps: [
    { caption: 'One command adds the server.' },
    { caption: 'Codex answers that it added it.' },
    { caption: 'It wrote one table into config.toml: the command and its arguments.' },
    { caption: 'codex mcp get shows it enabled, over standard input and output.' },
  ],
};

const removed = TICK_EVENT.changes?.find((change) => !('after' in change));

const tree: DrawingData = {
  kind: 'drawing',
  component: 'FilterTree',
  title: 'The filters, before and after the tick',
  alt: `A small tree of the filter state that loses its category leaf when the checkbox is ticked, beside a list that grows to ${LISTED.ticked.join(', ')}.`,
  source: `${FROM_CAPTURE}; the list is read back from jsdom`,
  markdown: [
    `1. **Fuel chosen:** the list shows ${LISTED.fuel.join(', ')}; \`Catalog.filters.category\` is \`"fuel"\`.`,
    `2. **"In stock only" ticked:** \`${TICK_EVENT.action?.type}\` changes \`Catalog.filters.inStockOnly\` from \`false\` to \`true\`, and \`${removed?.path}\` has a \`before\` of \`${json(removed?.before)}\` and no \`after\`. The list shows ${LISTED.ticked.join(', ')}.`,
    `3. **The write replaced the object:** \`get_state\` returns \`${json(FILTERS_BEFORE.state)}\`.`,
  ].join('\n'),
  steps: [
    { caption: 'Fuel chosen: the tree has a category and the list two fuel products.' },
    { caption: 'Tick In stock only: inStockOnly flips, and the category leaf drops away.' },
    { caption: `The write named ${TICK_EVENT.action?.type} replaced the whole filters object.` },
  ],
};

const before = testsOf(TEST_BEFORE);
const after = testsOf(TEST_AFTER);

const fix: DrawingData = {
  kind: 'drawing',
  component: 'FixAndTest',
  title: 'One line, two tests',
  alt: 'A one-line code change between a strip of two failing tests and a strip of two passing tests.',
  source: `${FROM_CAPTURE} and Node's test runner, one run for each strip`,
  markdown: [
    `- **Before:** ${before.tests.map((test) => `${test.passed ? '✔' : '✖'} ${test.name}`).join('; ')} (${before.pass}, ${before.fail}).`,
    '- **The fix:** `filters: { inStockOnly: ... }` becomes `filters: { ...state.filters, inStockOnly: ... }`.',
    `- **After:** ${after.tests.map((test) => `${test.passed ? '✔' : '✖'} ${test.name}`).join('; ')} (${after.pass}, ${after.fail}); \`get_state\` returns \`${json(FILTERS_AFTER.state)}\`.`,
  ].join('\n'),
  steps: [
    { caption: `On the store with the bug, both tests fail: ${before.pass}, ${before.fail}.` },
    { caption: 'The fix keeps the other fields of filters.' },
    { caption: `After it, both pass: ${after.pass}, ${after.fail}.` },
  ],
};

export const VISUALS: Record<string, VisualData> = { flow, config, tree, fix };
