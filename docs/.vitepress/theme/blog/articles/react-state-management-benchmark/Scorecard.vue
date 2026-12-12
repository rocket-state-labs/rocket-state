<script setup lang="ts">
/**
 * The whole scorecard: every row of the report against each of the other libraries, a cell for
 * each pairing in the colour of its verdict, as `benchmarks/comparison.json` gives it. The speed
 * and memory rows fill first, then the startup and bytes rows, drawn at the same size, then the
 * cells where another library has the lower mean are outlined.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { LIBRARIES, METRICS, verdictWords, type Metric, type Verdict } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const GROUPS = [
  { kind: 'duration', name: 'speed', fromStep: 0 },
  { kind: 'memory', name: 'memory', fromStep: 0 },
  { kind: 'startup', name: 'startup', fromStep: 1 },
  { kind: 'size', name: 'bytes', fromStep: 1 },
];

const SHORT_LIBRARY: Record<string, string> = { legend: 'Legend', reduxToolkit: 'RTK' };
const SHORT_METRIC: Record<string, string> = {
  '08_append1k': 'append rows',
  '23_update5-memory': 'update memory (5 cycles)',
  '25_run-clear-memory': 'create and clear (5 cycles)',
  '26_run-10k-memory': 'run memory, 10,000 rows',
  '33_startup-mainthreadcost': 'main-thread work',
  '42_size-compressed': 'compressed size (brotli)',
};

const NAME_WIDTH = 196;
const CELL = 54;
const ROW = 15;
const HEADER = 34;
const GROUP_GAP = 20;

interface Placed {
  metric: Metric;
  y: number;
  fromStep: number;
}

const placed = computed<{ rows: Placed[]; headings: Array<{ name: string; y: number }>; height: number }>(() => {
  const rows: Placed[] = [];
  const headings: Array<{ name: string; y: number }> = [];
  let y = HEADER;
  for (const group of GROUPS) {
    y += GROUP_GAP;
    headings.push({ name: group.name, y: y - 6 });
    for (const metric of METRICS.filter((candidate) => candidate.kind === group.kind)) {
      rows.push({ metric, y, fromStep: group.fromStep });
      y += ROW;
    }
  }
  return { rows, headings, height: y + 52 };
});

const VERDICT_CLASS: Record<Verdict, string> = {
  ahead: 'is-ahead',
  'ahead (within noise)': 'is-ahead-noise',
  tied: 'is-tied',
  'behind (within noise)': 'is-behind-noise',
  behind: 'is-behind',
};

/** The key, in two lines: where Rocket State is ahead or level, then where another library's mean is lower. */
const LEGEND: Array<{ verdict: Verdict; x: number; line: number }> = [
  { verdict: 'ahead', x: 0, line: 0 },
  { verdict: 'ahead (within noise)', x: 82, line: 0 },
  { verdict: 'tied', x: 252, line: 0 },
  { verdict: 'behind', x: 0, line: 1 },
  { verdict: 'behind (within noise)', x: 196, line: 1 },
];

const isBehind = (verdict: Verdict) => verdict.startsWith('behind');
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg :viewBox="`0 0 640 ${placed.height}`" role="img" :aria-label="data.alt" class="bench-score">
      <text
        v-for="(library, index) in LIBRARIES"
        :key="library.id"
        class="sc-library"
        :x="NAME_WIDTH + index * CELL + CELL / 2"
        y="22"
        text-anchor="middle"
      >
        {{ SHORT_LIBRARY[library.id] ?? library.label }}
      </text>
      <text v-for="heading in placed.headings" :key="heading.name" class="rv-quiet" x="0" :y="heading.y">{{ heading.name }}</text>
      <g v-for="row in placed.rows" :key="row.metric.id" class="sc-row" :class="{ 'is-shown': step >= row.fromStep }">
        <text class="sc-name" x="0" :y="row.y + 11">{{ SHORT_METRIC[row.metric.id] ?? row.metric.name }}</text>
        <rect
          v-for="(library, index) in LIBRARIES"
          :key="library.id"
          class="sc-cell"
          :class="[VERDICT_CLASS[row.metric.libraries[library.id].result.verdict], { 'is-quieted': step >= 2 && !isBehind(row.metric.libraries[library.id].result.verdict) }]"
          :x="NAME_WIDTH + index * CELL + 2"
          :y="row.y + 1"
          :width="CELL - 4"
          :height="ROW - 3"
          rx="2.5"
          :style="{ transitionDelay: `${index * 40}ms` }"
        >
          <title>{{ `${row.metric.name} against ${library.label}: ${verdictWords(row.metric.libraries[library.id].result.verdict, library.label)}` }}</title>
        </rect>
      </g>
      <g v-for="entry in LEGEND" :key="entry.verdict" :transform="`translate(${entry.x} ${placed.height - 32 + entry.line * 18})`">
        <rect class="sc-cell is-key" :class="VERDICT_CLASS[entry.verdict]" x="0" y="-9" width="14" height="10" rx="2" />
        <text class="sc-key" x="20" y="0">{{ verdictWords(entry.verdict) }}</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .sc-library {
  font-size: 10px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .sc-name {
  font-family: var(--rs-font-body);
  font-size: 11px;
  fill: var(--rs-text);
}

.sc-row {
  transition: opacity 0.4s ease;
}

.sc-row:not(.is-shown) {
  opacity: 0.18;
}

.sc-cell {
  fill: var(--rs-border);
  stroke: transparent;
  transition:
    fill 0.35s ease,
    stroke 0.35s ease,
    opacity 0.35s ease;
}

.sc-row.is-shown .sc-cell.is-ahead,
.sc-cell.is-key.is-ahead {
  fill: var(--rs-orange);
}

.sc-row.is-shown .sc-cell.is-ahead-noise,
.sc-cell.is-key.is-ahead-noise {
  fill: rgba(246, 130, 31, 0.12);
  stroke: var(--rs-orange);
  stroke-width: 1.2;
}

.sc-row.is-shown .sc-cell.is-tied,
.sc-cell.is-key.is-tied {
  fill: var(--rs-green);
}

.sc-row.is-shown .sc-cell.is-behind-noise,
.sc-cell.is-key.is-behind-noise {
  fill: rgba(110, 140, 180, 0.12);
  stroke: #6e8cb4;
  stroke-width: 1.2;
}

.sc-row.is-shown .sc-cell.is-behind,
.sc-cell.is-key.is-behind {
  fill: #6e8cb4;
}

.sc-cell.is-quieted {
  opacity: 0.25;
}

.rv-stage svg .sc-key {
  font-size: 9.5px;
  fill: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .sc-row,
  .sc-cell {
    transition: none !important;
  }
}
</style>
