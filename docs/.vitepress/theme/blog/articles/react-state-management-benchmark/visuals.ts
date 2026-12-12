import type { DrawingData, VisualData } from '../../visuals/types.ts';
import {
  FACTS,
  LIBRARIES,
  METRICS,
  PAIRINGS,
  ROCKET_APP,
  SPEED_METRICS,
  STRIP,
  STRIP_ROW,
  labelOf,
  labelOfApp,
  ledOf,
  metricOf,
  verdictWords,
  type Verdict,
} from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="benchmark.scorecard" />`). */
const FROM_STORED_RUN = 'Read from the stored run: benchmarks/comparison.json and benchmarks/krausest/results.json';

const chain: DrawingData = {
  kind: 'drawing',
  component: 'BenchChain',
  title: 'How the benchmark is built',
  alt: 'A flow from one table app to nine library builds, a Chrome click and trace, and a fixed verdict rule.',
  source: 'Conceptual: the versions are those of the stored run',
  markdown:
    'One table app; a build of it for each library (Rocket State, Jotai, Redux Toolkit and Recoil written by us, Zustand adapted, the others the official apps); one Chrome on one machine taking the builds in turns; a real click and the Chrome trace that times it; and a fixed rule that turns two results into "ahead", "tied" or "another library lower".',
  steps: [
    { caption: 'One app: a table of rows, the same HTML and the same buttons for every library.' },
    { caption: `${FACTS.libraryCount} builds. The ones tagged "ours" were written for this comparison.` },
    { caption: 'One Chrome on one machine, the builds taking turns: sample 1 of each, then sample 2.' },
    { caption: 'A real click, and the Chrome trace times it until the result is painted.' },
    { caption: 'A fixed rule turns two results into a verdict.' },
  ],
};

/** A mean and its interval as the report prints them: three figures, the interval to two places. */
function meanCell(mean: number, interval: number): string {
  const digits = mean < 10 ? 2 : 1;
  return `${mean.toFixed(digits)} ± ${interval.toFixed(2)}`;
}

const speedTable: DrawingData = {
  kind: 'drawing',
  component: 'SpeedGrid',
  title: 'Speed, every row (ms, lower is better)',
  alt: 'A table of the nine speed rows for nine libraries, each cell the mean in milliseconds with its 95% interval, Rocket State first.',
  source: `${FROM_STORED_RUN}. Each cell is the mean of ${FACTS.speedRuns} samples (${FACTS.selectRuns} for select row) and its 95% interval.`,
  markdown: [
    `| Library | ${SPEED_METRICS.map((metric) => metric.name).join(' | ')} |`,
    `| :-- | ${SPEED_METRICS.map(() => '--:').join(' | ')} |`,
    `| Rocket State | ${SPEED_METRICS.map((metric) => meanCell(metric.rocket.mean, metric.rocket.ci95)).join(' | ')} |`,
    ...LIBRARIES.map(
      (library) =>
        `| ${library.label} | ${SPEED_METRICS.map((metric) => {
          const { stat } = metric.libraries[library.id];
          return meanCell(stat.mean, stat.ci95);
        }).join(' | ')} |`,
    ),
  ].join('\n'),
  steps: [
    { caption: 'Creating and replacing rows, and a partial update. The lowest mean of each row is in orange.' },
    { caption: 'Select, swap and remove one row.' },
    { caption: 'Create many rows, append and clear. Rocket State has the lowest mean on every row.' },
  ],
};

const ahead = PAIRINGS.filter((verdict) => verdict.startsWith('ahead')).length;
const otherLower = PAIRINGS.filter((verdict) => verdict.startsWith('behind')).length;
const rowsOtherLower = METRICS.filter((metric) => Object.values(metric.libraries).some((entry) => entry.result.verdict.startsWith('behind')));
/** The rows where another library's mean is lower, said as the drawing heads them (startup, bytes), any other row by name. */
const SPENT_KINDS: Record<string, string> = { startup: 'startup', size: 'bytes' };
const spentOn = [
  ...new Set(rowsOtherLower.map((metric) => SPENT_KINDS[metric.kind]).filter((kind) => kind !== undefined)),
  ...rowsOtherLower.filter((metric) => SPENT_KINDS[metric.kind] === undefined).map((metric) => metric.name),
];
const spentList = spentOn.length > 1 ? `${spentOn.slice(0, -1).join(', ')} and ${spentOn[spentOn.length - 1]}` : spentOn.join('');

/** A pairing in the Markdown copy: `Zustand ahead`, `Zustand tied`, `Zustand lower`. */
const pairingWords = (verdict: Verdict, label: string) =>
  verdict.startsWith('behind') ? verdictWords(verdict, label) : `${label} ${verdictWords(verdict)}`;

const scorecard: DrawingData = {
  kind: 'drawing',
  component: 'Scorecard',
  title: 'The whole scorecard',
  alt: `A grid of ${METRICS.length} benchmark rows by ${LIBRARIES.length} libraries coloured by whether Rocket State is ahead, tied, or another library has the lower mean.`,
  source: `${FROM_STORED_RUN}, by the report's own rule`,
  markdown: METRICS.map(
    (metric) =>
      `- **${metric.name}:** ${LIBRARIES.map((library) => pairingWords(metric.libraries[library.id].result.verdict, library.label)).join(', ')}`,
  ).join('\n'),
  steps: [
    {
      caption: `Speed and memory: Rocket State leads ${ledOf('duration')} speed tests and ${ledOf('memory')} memory tests.`,
    },
    { caption: 'Startup and bytes, drawn at the same size: the rows where the lower mean belongs to a library with fewer bytes.' },
    {
      caption: `${ahead} pairings ahead and ${FACTS.ties} tied. Another library has the lower mean in ${otherLower}, on ${rowsOtherLower.length} rows: ${spentList}, what per-field tracking spends to buy the rest.`,
    },
  ],
};

const strip: DrawingData = {
  kind: 'drawing',
  component: 'SampleStrip',
  title: `Every sample of ${metricOf(STRIP_ROW).name}`,
  alt: `A dot plot of ${STRIP[ROCKET_APP].length} timing samples per library for creating 10,000 rows on one shared axis, with each library's mean and interval marked.`,
  source: 'Every sample of the stored run (benchmarks/krausest/results.json)',
  markdown: Object.entries(STRIP)
    .map(([app, samples]) => `- **${labelOfApp(app)}:** ${samples.length} samples, from ${Math.min(...samples).toFixed(2)} to ${Math.max(...samples).toFixed(2)} ms`)
    .join('\n'),
  steps: [
    { caption: `${STRIP[ROCKET_APP].length} samples for each library, on one time axis.` },
    { caption: 'Each mean, and its 95% interval, which is narrower than the dots.' },
    { caption: 'The slowest of ours is faster than the fastest of theirs on this row.' },
  ],
};

export const VISUALS: Record<string, VisualData> = { chain, speedTable, scorecard, strip };

/** For the cover: the libraries' labels in the report's order. */
export const LIBRARY_LABELS = LIBRARIES.map((library) => labelOf(library.id));
