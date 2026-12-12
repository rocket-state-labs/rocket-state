import type { DrawingData, VisualData } from '../../visuals/types.ts';
import { CI_LINES, CI_RUN, LIMITS, SWEEP } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="testing.containers" />`). */
const containers: DrawingData = {
  kind: 'drawing',
  component: 'ContainerChain',
  title: 'One release, three containers',
  alt: 'A diagram of one release moving through copy, install and test containers, with only an exit status returning to the runner.',
  source: 'Conceptual: the steps of container-steps.ts and container-arguments.ts; the versions are an example',
  markdown: `The runner plans the releases newest first, at most ${LIMITS.adapterCap} for an adapter line. A baseline is built once per run; for each release it is copied into a fresh volume with no network; the release is installed with its scripts off; its tests run with no network at all, the only step that runs the release; and only the exit status comes back, as passed, failed or skipped. The volume is deleted.`,
  steps: [
    { caption: 'Newest release first, up to the cap.' },
    { caption: 'A fresh copy for this release. No network.' },
    { caption: 'Installed alone. Its scripts do not run.' },
    { caption: 'Tests run with no network at all.' },
    { caption: 'Only the exit status comes back.' },
  ],
};

const jobs: DrawingData = {
  kind: 'drawing',
  component: 'TwoJobs',
  title: 'Two jobs, so a release never meets a token',
  alt: 'Two lanes, one that runs releases with read-only access and one that records results with write access, joined by a filter that drops results it did not plan.',
  source: 'Conceptual: the permissions of the two workflow files, the filter of results.ts',
  markdown:
    'The test job can only read and holds no token; it runs the releases in containers. The report job holds the write permissions; it installs nothing and runs no test. Between them, the results file, and a filter that keeps only what the plan expected: a result for a release outside the plan is dropped. What passed becomes a pull request.',
  steps: [
    { caption: 'The job that runs releases can only read, and holds no key.' },
    { caption: 'Not in the plan: dropped.' },
    { caption: 'The job that holds the key installs nothing and runs no test.' },
  ],
};

const total = Math.max(...SWEEP.map((row) => row.tests));

const sweep: DrawingData = {
  kind: 'drawing',
  component: 'SweepBars',
  title: 'The Zustand replay',
  alt: `Bars of ${total} tests for ${SWEEP.length} Zustand releases, passed in orange and skipped in grey, with fewer skips in newer releases.`,
  source: 'Recorded once in a copy of the repository, with no install (recorded/zustand-sweep.txt)',
  markdown: SWEEP.map(
    (row) => `- **${row.version}**${row.isPinned ? ' (pinned)' : ''}: ${row.passed} passed, ${row.skipped} skipped, exit ${row.exit}`,
  ).join('\n'),
  steps: [
    { caption: `${SWEEP[0].version} and ${SWEEP[1].version}: the same ${total} tests, ${SWEEP[0].skipped} of them skipped.` },
    { caption: 'The skips shrink as the releases gain what the tests ask for.' },
    { caption: `Same command, same ${total} tests. Skips are features the release does not have.` },
  ],
};

const ciRun: DrawingData = {
  kind: 'drawing',
  component: 'CiTerminal',
  title: `gh run view ${CI_RUN.id}`,
  alt: `A terminal with the CI run on commit ${CI_RUN.commit}: ${CI_RUN.jobs} jobs, ${CI_RUN.adapterJobs} pinned adapter jobs and ${CI_RUN.reactJobs} React jobs, all successful.`,
  source: 'Read from GitHub with gh run view, and recorded beside the article',
  markdown: ['```text', ...CI_LINES, '```'].join('\n'),
  steps: [
    { caption: 'The run on the commit that put the adapters on main.' },
    { caption: `${CI_RUN.adapterJobs} pinned adapter jobs and ${CI_RUN.reactJobs} React jobs, all successful.` },
    { caption: 'The adapter jobs, by library: one per pinned release.' },
  ],
};

export const VISUALS: Record<string, VisualData> = { containers, jobs, sweep, ciRun };
