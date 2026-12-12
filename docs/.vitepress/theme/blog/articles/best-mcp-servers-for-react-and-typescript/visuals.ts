import type { DrawingData, MatrixCell, MatrixData, VisualData } from '../../visuals/types.ts';
import { STUCK_STORY, buttonText } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="mcpservers.stuck" />`). */
const AS_DOCUMENTED = "As each tool's own pages described it when we wrote this. These tools change";

const byQuestion: MatrixData = {
  kind: 'matrix',
  title: 'Pick by question (a sketch)',
  alt: 'A matrix pairing six debugging questions with the six jobs of MCP servers and the tools that do each job.',
  source: 'Conceptual: the jobs are this article’s grouping, the tools those it reads',
  corner: 'The question your agent cannot answer',
  columns: ['Job', 'Tools in this article'],
  rows: [
    { label: 'Is this API current?', cells: [{ text: 'Docs' }, { text: 'Context7' }] },
    { label: 'What does the page show after a click?', cells: [{ text: 'Browser' }, { text: 'Playwright MCP, Chrome DevTools MCP' }] },
    { label: 'What does the pull request say?', cells: [{ text: 'Repository' }, { text: 'GitHub MCP Server, MCP reference servers' }] },
    { label: 'Which store changed?', cells: [{ text: 'State' }, { text: 'React DevTools for agents, Reactotron MCP, Rocket State MCP' }] },
    { label: 'Does the test pass?', cells: [{ text: 'Testing' }, { text: 'Playwright MCP and Test Agents, Storybook MCP' }] },
    { label: 'What threw?', cells: [{ text: 'Errors' }, { text: 'Sentry MCP, Next.js DevTools MCP' }] },
  ],
  steps: [
    { caption: 'A stale API: docs.', rows: 1, columns: 2 },
    { caption: 'Page content: browser.', rows: 2, columns: 2 },
    { caption: 'Pull requests: repository.', rows: 3, columns: 2 },
    { caption: 'A wrong value: state.', rows: 4, columns: 2, lit: [3] },
    { caption: 'A failing flow: testing.', rows: 5, columns: 2 },
    { caption: 'A crash: errors. Pick by question, not by score.', rows: 6, columns: 2 },
  ],
};

const layers: DrawingData = {
  kind: 'drawing',
  component: 'AppLayers',
  title: 'Which tool reads which layer (a sketch)',
  alt: 'A diagram of an agent connected to four layers of a running React app, each layer read by different MCP servers.',
  source: 'Conceptual: the layers of one running app, and the tools that read each',
  markdown: [
    'An agent, and four layers of one running React app, each read by different tools:',
    '',
    '- The page and its DOM: Playwright MCP, Chrome DevTools MCP.',
    '- Components: React DevTools for agents, through Chrome DevTools MCP.',
    '- Stores: Reactotron MCP, Rocket State MCP.',
    '- Errors and logs: Sentry MCP, Next.js DevTools MCP.',
  ].join('\n'),
  steps: [
    { caption: 'The page: what the user sees.' },
    { caption: 'Components: what rendered.' },
    { caption: 'Stores: what the app remembers.' },
    { caption: 'Errors: what threw.' },
  ],
};

const stuck: DrawingData = {
  kind: 'drawing',
  component: 'StuckButton',
  title: 'The stuck button, in two windows',
  alt: `A browser window whose button stays on ${buttonText(STUCK_STORY.after)} beside a request log showing a 503, and a terminal where the state server returns a saving event and then nothing.`,
  source: 'Captured from the MCP server built from this repository; jsdom stands in for the browser and a stub for the server. Calls made by a script, not by a model',
  markdown: [
    `- The page before the click: ${STUCK_STORY.before}.`,
    `- After the click: ${STUCK_STORY.after}.`,
    ...STUCK_STORY.requests.map((request) => `- The stand-in server's request log: \`${request}\`.`),
    `- \`wait_for_event\`: ${STUCK_STORY.first.events.map((event) => `\`${event.type}\`, \`${event.action?.type ?? ''}\``).join('; ')}, ${STUCK_STORY.changeLines.map((line) => `\`${line}\``).join(', ')}.`,
    `- A second \`wait_for_event\`: \`timedOut: ${String(STUCK_STORY.second.timedOut)}\`, no event.`,
    `- \`get_state\` for \`Cart.status\`: \`${JSON.stringify(STUCK_STORY.status)}\`.`,
  ].join('\n'),
  steps: [
    { caption: 'The button is ready.' },
    { caption: 'A click starts a save.' },
    { caption: `The server answered ${/(\d{3})$/.exec(STUCK_STORY.requests[0] ?? '')?.[1] ?? ''}.` },
    { caption: `The store says: ${String(STUCK_STORY.status)}.` },
    { caption: 'Nothing followed.' },
    { caption: 'Still saving.' },
  ],
};

/** A cell the vendor's own pages did not describe. */
const notStated: MatrixCell = { text: 'not stated' };
/** A thing Rocket State's server does not do: of its tools (`src/mcp/toolDefinitions.ts`) two start and stop its own listening, and the rest read. */
const no: MatrixCell = { text: 'no' };

const access: MatrixData = {
  kind: 'matrix',
  title: 'What each tool can change',
  alt: 'A grid of MCP servers showing which can click, run code, change app state or write to a remote service, and which only read.',
  source: `${AS_DOCUMENTED}. What Rocket State reports differs between adapters and its own pods`,
  corner: 'Tool',
  columns: ['Reads', 'Clicks, navigates', 'Runs code', 'Changes app state', 'Writes remotely'],
  rows: [
    { label: 'Playwright MCP', cells: [{ mark: 'yes' }, { text: '`browser_click`' }, { text: '`browser_run_code_unsafe`' }, notStated, notStated] },
    { label: 'Chrome DevTools MCP', cells: [{ mark: 'yes' }, { text: '`click`, `navigate_page`' }, { text: '`evaluate_script`' }, notStated, notStated] },
    { label: 'Reactotron MCP', cells: [{ mark: 'yes' }, notStated, notStated, { text: 'dispatches actions, replaces state' }, notStated] },
    { label: 'GitHub MCP Server', cells: [{ mark: 'yes' }, notStated, notStated, notStated, { text: 'unless read-only' }] },
    { label: 'Rocket State MCP', cells: [{ mark: 'yes' }, no, no, no, no] },
  ],
  steps: [
    { caption: 'Playwright MCP clicks, and has a tool that runs code.', rows: 1, columns: 5 },
    { caption: 'Chrome DevTools MCP clicks, navigates and evaluates scripts.', rows: 2, columns: 5 },
    { caption: "Reactotron's MCP server can dispatch actions and replace the state.", rows: 3, columns: 5 },
    { caption: 'GitHub MCP Server writes to GitHub, unless it runs read-only.', rows: 4, columns: 5 },
    { caption: 'Rocket State MCP reads what the app reported and changes nothing in it. Choose before you install.', rows: 5, columns: 5, lit: [4] },
  ],
};

export const VISUALS: Record<string, VisualData> = { byQuestion, layers, stuck, access };
