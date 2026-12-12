import type { DrawingData, VisualData } from '../../visuals/types.ts';
import { CANCELLED, GAPS, LEFT_OUT, LOG, PERMISSIONS, RUN_ID } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="lessons.gap" />`). */
const gap: DrawingData = {
  kind: 'drawing',
  component: 'RecordGap',
  title: 'The record and the gap',
  alt: 'A strip of tested Valtio and TanStack Query versions with hatched gaps for the releases left out and their reasons.',
  source: 'Read from compatibility/verified.json and supported-versions.ts',
  markdown: Object.entries(GAPS)
    .map(([line, cells]) => `- **${line}:** ${cells.map((cell) => (cell.isRecorded ? cell.version : `[${cell.version}, left out]`)).join(', ')}`)
    .join('\n'),
  steps: [
    { caption: 'The record, release by release, with a gap in each line.' },
    { caption: `Valtio: ${LEFT_OUT.filter((entry) => entry.line === 'valtio').length} releases whose ES module build Node cannot load.` },
    { caption: 'A release that cannot load is named, not hidden.' },
  ],
};

const jobs: DrawingData = {
  kind: 'drawing',
  component: 'TwoJobsLog',
  title: 'Who talks to whom in the daily check',
  alt: 'Two jobs, one that runs a release in a container with no network and one that records results with write access.',
  source: `The permissions as the log of run ${RUN_ID} printed them`,
  markdown: `The test job's token: ${PERMISSIONS['test job'].join(', ')}; it runs a release's code in a container with no network. The report job's token: ${PERMISSIONS['record job'].join(', ')}; it installs nothing and runs no test. Between them travels a results file.`,
  steps: [
    { caption: 'The job that runs a release can only read.' },
    { caption: 'A results file is all that crosses.' },
    { caption: 'Code of a release never runs beside a token that writes.' },
  ],
};

const eras: DrawingData = {
  kind: 'drawing',
  component: 'CancelEras',
  title: 'One cancelled fetch, three eras',
  alt: 'Three versions of TanStack Query sending different signals for a cancelled fetch, all reported as one cancelled event.',
  source: 'supported-versions.ts, the comment above TanStack Query; the adapter\'s queryActions.ts',
  markdown: `Up to ${CANCELLED.lastError}: an error action carrying a CancelledError. From ${CANCELLED.putBack}: a setState that puts the query back. From ${CANCELLED.insideCall}: the same, inside the cancelling call. The adapter reports all three as cancelled.`,
  steps: [
    { caption: `Up to ${CANCELLED.lastError}, a cancelled fetch is an error action.` },
    { caption: `From ${CANCELLED.putBack}, a setState that puts the query back.` },
    { caption: 'Three signals, one word in the report.' },
  ],
};

const log: DrawingData = {
  kind: 'drawing',
  component: 'WatchdogLog',
  title: `The watchdog's log, run ${RUN_ID}`,
  alt: 'A CI log with selected lines from the two jobs of one scheduled run: nothing new to test, nothing recorded, no pull request.',
  source: 'Selected lines of the log, read from GitHub and kept beside the article',
  markdown: ['```text', ...LOG.map((line) => `[${line.job}] ${line.text}`), '```'].join('\n'),
  steps: [
    { caption: 'The test job: nothing new to test.' },
    { caption: 'The record job: nothing passed that was not recorded already. A quiet day.' },
  ],
};

export const VISUALS: Record<string, VisualData> = { gap, jobs, eras, log };
