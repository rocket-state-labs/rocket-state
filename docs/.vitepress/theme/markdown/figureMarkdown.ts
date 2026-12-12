import comparison from '@benchmarks/comparison.json';
import { TOOL_DEFINITIONS } from '@rocket-internal/mcp/toolDefinitions';
import packageFile from '../../../../package.json';
import sizeLimits from '../../../../.size-limit.json';
import { ADAPTER_LINE_IDS, LINE_SUMMARIES } from '../components/compatibilityData';
import { buildAddedSizeTable, buildRaceTable } from '../components/raceTables';
import { countReleases, linesOf, sizeLimitOf } from '../hub/libraryFacts';
import type { BenchTable } from '../landing/bench/benchTables';
import { LIBRARIES, libraryOf } from '../libraries/libraries';
import type { Attributes } from '../../pageMarkdown.ts';
import { visualOf } from '../blog/articles/illustrations.ts';
import { readFact } from '../blog/facts.ts';
import { visualMarkdown } from '../blog/visuals/visualMarkdown.ts';

/**
 * The figures a component shows, as Markdown, read from the same data the component reads: the
 * size limits (`.size-limit.json`), the benchmark report (`benchmarks/comparison.json`, through
 * the race tables' own functions), the releases tested (`compatibility/verified.json`, through
 * `compatibilityData.ts`), the libraries (`LIBRARIES`) and the MCP server's tools. A page's
 * Markdown copy then carries the numbers its page shows, never a typed one.
 *
 * It is bundled for Node by `docs/scripts/build-page-copies.mjs`, which resolves the site's
 * aliases (`@benchmarks`, `@rocket-internal`) as VitePress does.
 */
type Renderer = (attributes: Attributes) => string;

interface Limit {
  name: string;
  path: string | string[];
  limit: string;
}

const LIMITS = sizeLimits as Limit[];

function table(header: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), line(header.map(() => ':--')), ...rows.map(line)].join('\n');
}

/** The size limits the build is held to, entry by entry: the library's own, or the adapters'. */
function sizeTable(which: 'library' | 'adapters' | 'all'): string {
  const chosen = LIMITS.filter((entry) => which === 'all' || entry.name.startsWith('adapters') === (which === 'adapters'));
  return table(['Entry point, as the size gate names it', 'Gzip limit'], chosen.map((entry) => [entry.name, entry.limit]));
}

/** How a library stands against Rocket State in a race, in words. */
function againstRocket(contender: BenchTable['contenders'][number]): string {
  if (contender.isRocket) return 'measured';
  if (contender.isTied) return 'tie';
  return `${Math.round(contender.extra * 100)}% more`;
}

/** A race of the benchmark report: every library's figure, Rocket State's row marked. */
function raceTable(race: BenchTable): string {
  const rows = race.contenders.map((contender) => {
    const name = contender.isRocket ? `**${contender.name}**` : contender.name;
    const value = `${contender.value.toFixed(race.unit === 'ms' ? 1 : 2)} ${race.unit}`;
    return [name, value, againstRocket(contender)];
  });
  return `**${race.title}**${race.cpuSlowdown > 1 ? ` (processor slowed ${race.cpuSlowdown}x)` : ''}\n\n${table(['Library', 'Result', 'Against Rocket State'], rows)}`;
}

/** `[["01_run1k", "Create 1,000 rows"]]`, as a page writes the races it shows. */
function readRaces(text: string | undefined): Array<[string, string]> {
  if (text === undefined) return [];
  try {
    return JSON.parse(text.replace(/'/g, '"')) as Array<[string, string]>;
  } catch {
    return [];
  }
}

function races(attributes: Attributes): string {
  return readRaces(attributes.tests)
    .map(([metricId, title]) => (metricId === 'added-size' ? buildAddedSizeTable(title) : buildRaceTable(metricId, title)))
    .filter((race): race is BenchTable => race !== undefined)
    .map(raceTable)
    .join('\n\n');
}

interface Metric {
  id: string;
  name: string;
  kind: string;
  unit: string;
  rocket?: { mean: number; count?: number };
  libraries: Record<string, { stat?: { mean: number }; result?: { verdict: string } }>;
}

const METRICS = comparison.metrics as unknown as Metric[];
const LIBRARY_IDS = (comparison.libraries as Array<{ id: string; label: string }>).map((library) => library.id);

/** How many tests of a kind Rocket State has the lowest figure on, as `BenchHeadline` counts. */
function ledCount(kind: string): { led: number; total: number } {
  const ofKind = METRICS.filter((metric) => metric.kind === kind && metric.rocket !== undefined);
  const led = ofKind.filter((metric) =>
    LIBRARY_IDS.every((id) => {
      const stat = metric.libraries[id]?.stat;
      return stat === undefined || (metric.rocket?.mean ?? Infinity) <= stat.mean;
    }),
  );
  return { led: led.length, total: ofKind.length };
}

function headline(): string {
  const speed = ledCount('duration');
  const memory = ledCount('memory');
  const runs = METRICS.find((metric) => metric.kind === 'duration')?.rocket?.count ?? 0;
  return [
    `- Lowest time on ${speed.led} of ${speed.total} speed tests, against ${LIBRARY_IDS.length} other libraries.`,
    `- Lowest memory on ${memory.led} of ${memory.total} memory tests.`,
    `- ${runs} measured runs of each timed test. The full report: https://rocket-state.com/why/report`,
  ].join('\n');
}

function verdicts(): string {
  const labels = comparison.libraries as Array<{ id: string; label: string }>;
  const rows = labels.map((library) => {
    const count = (verdict: string) => METRICS.filter((metric) => metric.libraries[library.id]?.result?.verdict === verdict).length;
    return [library.label, String(count('ahead')), String(count('tied')), String(count('behind'))];
  });
  return table(['Against', 'Rocket State ahead', 'Tied', 'Rocket State behind'], rows);
}

function releases(attributes: Attributes): string {
  const ids = attributes.lines === undefined || attributes.lines === 'adapters' ? ADAPTER_LINE_IDS : attributes.lines.split(',').map((id) => id.trim());
  const lines = ids.map((id) => LINE_SUMMARIES.find((line) => line.id === id)).filter((line) => line !== undefined);
  const items = lines.map((line) => `- ${line.label}: ${line.count} releases tested${line.range === null ? '' : `, ${line.range}`}`);
  return `Every stable release tested, ${lines.reduce((sum, line) => sum + line.count, 0)} in all:\n\n${items.join('\n')}`;
}

function inlineAddedSize(attributes: Attributes): string {
  const added = (comparison as { addedSize?: Array<{ app: string; gzipBytes: number }> }).addedSize ?? [];
  const ours = added.find((entry) => entry.app === 'rocket-keyed');
  if (ours === undefined) return '';
  if (attributes.smaller !== undefined) return String(added.filter((entry) => entry.gzipBytes < ours.gzipBytes).length);
  return `${(ours.gzipBytes / 1024).toFixed(2)} KB`;
}

function inlineGap(attributes: Attributes): string {
  const metric = METRICS.find((other) => other.id === attributes.metric);
  const others = Object.values(metric?.libraries ?? {}).flatMap((library) => (library.stat === undefined ? [] : [library.stat.mean]));
  if (metric?.rocket === undefined || others.length === 0) return '';
  const distance = Math.abs(metric.rocket.mean - Math.min(...others));
  return metric.unit === 'MB' && distance < 1 ? `${Math.round(distance * 1024)} KB` : `${Math.round(distance)} ${metric.unit}`;
}

function repositoryUrl(): string {
  const repository = (packageFile as { repository?: { url?: string } }).repository?.url ?? '';
  return repository.replace(/^git\+/, '').replace(/\.git$/, '');
}

/** The components that show figures, each as the Markdown of what it shows. */
export const BLOCK_FIGURES: Record<string, Renderer> = {
  AdapterEntries: () => sizeTable('adapters'),
  BenchChart: (attributes) => {
    const race = buildRaceTable(attributes.metric ?? '', attributes.title ?? attributes.metric ?? '');
    return race === undefined ? '' : raceTable(race);
  },
  BenchHeadline: headline,
  BlogVisual: (attributes) => {
    const data = visualOf(attributes.id ?? '');
    if (data === undefined) throw new Error(`No article has a visual called "${attributes.id ?? ''}"`);
    return visualMarkdown(data);
  },
  BenchRaces: races,
  EntryPoints: () => sizeTable('library'),
  HubHero: (attributes) => {
    const library = libraryOf(attributes.library ?? '');
    const count = countReleases(linesOf(attributes.lines ?? ''));
    return `- Import: \`import { ${attributes.imports ?? ''} } from '${library.entry}';\`\n- Releases tested: ${count}\n- ${attributes.fact ?? ''}: ${attributes['fact-text'] ?? attributes.factText ?? ''}`;
  },
  HubSize: (attributes) => `\`${attributes.entry ?? ''}\` adds at most ${sizeLimitOf(attributes.entry ?? '')} of gzip.`,
  LibraryGrid: () => LIBRARIES.map((library) => `- [${library.name}](https://rocket-state.com${library.link}): \`${library.entry}\``).join('\n'),
  ReactVersions: () => releases({ lines: 'react' }),
  RecipeSource: (attributes) => `The whole file: ${repositoryUrl()}/blob/main/recipes/${attributes.path ?? ''}`,
  SizeChart: () => raceTable(buildAddedSizeTable('What each library adds to the same app')),
  SizeLimits: () => sizeTable('all'),
  ToolDeck: () => TOOL_DEFINITIONS.map((tool) => `- \`${tool.name}\`: ${tool.title}`).join('\n'),
  Verdicts: verdicts,
  VerifiedReleases: releases,
};

/** The components that put a figure inside a sentence. */
export const INLINE_FIGURES: Record<string, Renderer> = {
  AddedSize: inlineAddedSize,
  BenchGap: inlineGap,
  Fact: (attributes) => readFact(attributes.name ?? ''),
  BenchSampleCount: () => String(METRICS.find((metric) => metric.kind === 'duration')?.rocket?.count ?? ''),
};
