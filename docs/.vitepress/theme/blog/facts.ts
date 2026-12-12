import { DEFAULT_EVENT_LIMIT, DEFAULT_MCP_PORT } from '@rocket-internal/mcp/wire';
import { TOOL_DEFINITIONS } from '@rocket-internal/mcp/toolDefinitions';
import { BENCH_LIBRARY_IDS, countLed, samplesPerTest } from '../components/benchHeadline';
import { LINE_SUMMARIES } from '../components/compatibilityData';
import { countReleases, linesOf, sizeLimitOf } from '../hub/libraryFacts';
import { articleFactOf } from './articles/illustrations.ts';

/**
 * The figures an article's sentence may carry, each read from the repository by name:
 * `<Fact name="mcp.port" />`. A name this file does not know throws, so `pnpm docs:check` fails
 * on it before a page could show a wrong or empty figure. The names are listed in CONTRIBUTING.md,
 * "Illustrating an article".
 *
 *   mcp.port, mcp.eventLimit, mcp.tools   the server's defaults and how many tools it lists
 *   size.<entry>                          an entry's gzip limit: size.rocket-state/adapters/zustand
 *   releases.<lines>                      releases tested: releases.zustand, releases.redux,redux-toolkit
 *   releases.all                          releases tested, every library together
 *   bench.led.speed, bench.tests.speed    the benchmark headline's count (and memory for speed)
 *   bench.libraries, bench.samples        libraries measured against, runs behind every bar
 *   <article key>.<name>                  an article's own figure, from its capture
 */
const FIXED: Record<string, () => string> = {
  'mcp.port': () => String(DEFAULT_MCP_PORT),
  'mcp.eventLimit': () => String(DEFAULT_EVENT_LIMIT),
  'mcp.tools': () => String(TOOL_DEFINITIONS.length),
  'releases.all': () => countReleases(LINE_SUMMARIES).toLocaleString('en-US'),
  'bench.led.speed': () => String(countLed('duration').led),
  'bench.tests.speed': () => String(countLed('duration').total),
  'bench.led.memory': () => String(countLed('memory').led),
  'bench.tests.memory': () => String(countLed('memory').total),
  'bench.libraries': () => String(BENCH_LIBRARY_IDS.length),
  'bench.samples': () => String(samplesPerTest() ?? ''),
};

/** The kinds of name that take a part of their own after the prefix. */
const BY_PREFIX: Record<string, (rest: string) => string> = {
  size: (entry) => sizeLimitOf(entry),
  releases: (lines) => countReleases(linesOf(lines)).toLocaleString('en-US'),
};

/** The figure a name reads, as a sentence prints it. An unknown name throws. */
export function readFact(name: string): string {
  const fixed = FIXED[name];
  if (fixed !== undefined) return fixed();
  const dot = name.indexOf('.');
  const byPrefix = BY_PREFIX[name.slice(0, dot)];
  if (byPrefix !== undefined) return byPrefix(name.slice(dot + 1));
  const ofArticle = articleFactOf(name);
  if (ofArticle !== undefined) return ofArticle;
  throw new Error(`No figure is called "${name}" (theme/blog/facts.ts lists the names)`);
}

/** The fixed names, for the guide and the tests. */
export const FIXED_FACT_NAMES = Object.keys(FIXED);
