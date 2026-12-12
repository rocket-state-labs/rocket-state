<script setup lang="ts">
/**
 * Every speed row for every library, as the stored report prints it: a column for each operation,
 * a row for each library, each cell the mean in milliseconds over its 95% interval. The columns
 * fill three at a time; the lowest mean of each column is drawn in orange once it is shown, and
 * the last step lights Rocket State's row. Read from `benchmarks/comparison.json`.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { LIBRARIES, SPEED_METRICS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** The operations' names on two short lines each, so nine columns fit. */
const HEADINGS: Record<string, [string, string]> = {
  '01_run1k': ['create', 'rows'],
  '02_replace1k': ['replace', 'all rows'],
  '03_update10th1k': ['partial', 'update'],
  '04_select1k': ['select', 'row'],
  '05_swap1k': ['swap', 'rows'],
  '06_remove-one-1k': ['remove', 'row'],
  '07_create10k': ['create', 'many rows'],
  '08_append1k': ['append', 'rows'],
  '09_clear1k': ['clear', 'rows'],
};

const NAME_WIDTH = 100;
const COLUMN = 60;
const TOP = 40;
const ROW = 34;

interface Cell {
  mean: number;
  interval: number;
}

const ROWS: Array<{ label: string; isOurs: boolean; cells: Cell[] }> = [
  {
    label: 'Rocket State',
    isOurs: true,
    cells: SPEED_METRICS.map((metric) => ({ mean: metric.rocket.mean, interval: metric.rocket.ci95 })),
  },
  ...LIBRARIES.map((library) => ({
    label: library.label,
    isOurs: false,
    cells: SPEED_METRICS.map((metric) => ({
      mean: metric.libraries[library.id].stat.mean,
      interval: metric.libraries[library.id].stat.ci95,
    })),
  })),
];

const lowestOf = SPEED_METRICS.map((_metric, column) => Math.min(...ROWS.map((row) => row.cells[column].mean)));

/** Three figures for a mean, two places for an interval, as the report prints them. */
const meanText = (mean: number) => (mean < 10 ? mean.toFixed(2) : mean < 100 ? mean.toFixed(1) : mean.toFixed(0));
const intervalText = (interval: number) => `±${interval.toFixed(2)}`;

const columnsAt = (step: number) => Math.min(SPEED_METRICS.length, (step + 1) * 3);
const height = TOP + ROWS.length * ROW + 6;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg :viewBox="`0 0 640 ${height}`" role="img" :aria-label="data.alt" class="bench-grid">
      <g v-for="(metric, column) in SPEED_METRICS" :key="metric.id" :class="{ 'sg-shown': column < columnsAt(step) }" class="sg-column">
        <text class="sg-heading" :x="NAME_WIDTH + column * COLUMN + COLUMN / 2" y="14" text-anchor="middle">{{ HEADINGS[metric.id]?.[0] ?? metric.name }}</text>
        <text class="sg-heading" :x="NAME_WIDTH + column * COLUMN + COLUMN / 2" y="27" text-anchor="middle">{{ HEADINGS[metric.id]?.[1] ?? '' }}</text>
      </g>
      <g v-for="(row, rowIndex) in ROWS" :key="row.label" class="sg-row" :class="{ 'is-ours': row.isOurs, 'is-lit': row.isOurs && step === steps.length - 1 }">
        <rect class="sg-band" x="0" :y="TOP + rowIndex * ROW" width="640" :height="ROW - 2" rx="6" />
        <text class="sg-name" x="10" :y="TOP + rowIndex * ROW + 20">{{ row.label }}</text>
        <g
          v-for="(cell, column) in row.cells"
          :key="column"
          class="sg-cell"
          :class="{ 'sg-shown': column < columnsAt(step), 'is-lowest': cell.mean === lowestOf[column] }"
          :style="{ transitionDelay: `${(column % 3) * 90 + rowIndex * 20}ms` }"
        >
          <text class="sg-mean" :x="NAME_WIDTH + column * COLUMN + COLUMN / 2" :y="TOP + rowIndex * ROW + 15" text-anchor="middle">{{ meanText(cell.mean) }}</text>
          <text class="sg-interval" :x="NAME_WIDTH + column * COLUMN + COLUMN / 2" :y="TOP + rowIndex * ROW + 27" text-anchor="middle">{{ intervalText(cell.interval) }}</text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .sg-heading {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
  transition: fill 0.3s ease;
}

.rv-stage svg .sg-column.sg-shown .sg-heading {
  fill: var(--rs-text);
}

.sg-band {
  fill: transparent;
  transition: fill 0.4s ease;
}

.sg-row:nth-child(odd) .sg-band {
  fill: var(--rs-paper-tint);
}

.sg-row.is-lit .sg-band {
  fill: var(--rs-orange-soft);
}

.rv-stage svg .sg-name {
  font-family: var(--rs-font-body);
  font-size: 11.5px;
  fill: var(--rs-text);
}

.rv-stage svg .sg-row.is-ours .sg-name {
  font-weight: 600;
  fill: var(--rs-orange-deep);
}

.sg-cell {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.sg-cell.sg-shown {
  opacity: 1;
}

.rv-stage svg .sg-mean {
  font-size: 11.5px;
  fill: var(--rs-text);
}

.rv-stage svg .sg-cell.is-lowest .sg-mean {
  font-weight: 700;
  fill: var(--rs-orange-deep);
}

.rv-stage svg .sg-interval {
  font-size: 8.5px;
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .sg-cell,
  .sg-band,
  .rv-stage svg .sg-heading {
    transition: none !important;
  }
}
</style>
