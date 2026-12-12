<script setup lang="ts">
/**
 * The Zustand replay, release by release: a bar of every test of the adapter's files, the passed
 * ones orange and the skipped grey, the exit status at its end, and a pin on the releases that
 * also run on every pull request. The skips shrink as the releases gain what the tests ask for.
 * Read from the replay recorded beside the article (`recorded/zustand-sweep.txt`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { SWEEP } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LEFT = 86;
const RIGHT = 590;
const ROW = 36;
const TOP = 30;
const total = Math.max(...SWEEP.map((row) => row.tests));
const cellWidth = (RIGHT - LEFT) / total;

/** Rows shown at each step: two, four, then all. */
const rowsAt = (step: number) => Math.min(SWEEP.length, (step + 1) * 2);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg :viewBox="`0 0 640 ${TOP + SWEEP.length * ROW + 30}`" role="img" :aria-label="data.alt" class="testing-sweep">
      <text class="rv-quiet" :x="LEFT" y="14">{{ total }} tests, passed and skipped</text>
      <text class="rv-quiet" x="640" y="14" text-anchor="end">exit</text>
      <g v-for="(row, index) in SWEEP" :key="row.version" class="ts-row" :class="{ 'is-shown': index < rowsAt(step) }">
        <text class="ts-version" x="0" :y="TOP + index * ROW + 16">{{ row.version }}</text>
        <g v-if="row.isPinned" class="ts-pin" :transform="`translate(66 ${TOP + index * ROW + 4})`">
          <circle cx="5" cy="5" r="4" />
          <line x1="5" y1="9" x2="5" y2="16" />
        </g>
        <rect
          v-for="cell in row.tests"
          :key="cell"
          class="ts-cell"
          :class="cell <= row.passed ? 'is-passed' : 'is-skipped'"
          :x="LEFT + (cell - 1) * cellWidth"
          :y="TOP + index * ROW + 2"
          :width="Math.max(1, cellWidth - 1.2)"
          height="18"
          rx="1"
          :style="{ transitionDelay: `${cell * 6}ms` }"
        />
        <text class="ts-count" :x="LEFT" :y="TOP + index * ROW + 32">{{ `${row.passed} passed, ${row.skipped} skipped` }}</text>
        <text class="ts-exit" x="640" :y="TOP + index * ROW + 16" text-anchor="end">{{ row.exit }}</text>
      </g>
      <g class="ts-key" :transform="`translate(0 ${TOP + SWEEP.length * ROW + 16})`">
        <g class="ts-pin" transform="translate(0 -9)">
          <circle cx="5" cy="5" r="4" />
          <line x1="5" y1="9" x2="5" y2="16" />
        </g>
        <text x="16" y="4">pinned: also run on every pull request</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .ts-version {
  font-size: 12px;
  fill: var(--rs-text);
}

.ts-pin circle {
  fill: var(--rs-orange);
}

.ts-pin line {
  stroke: var(--rs-orange);
  stroke-width: 1.6;
}

.ts-cell {
  fill: var(--rs-border);
  transition: fill 0.25s ease;
}

.ts-row.is-shown .ts-cell.is-passed {
  fill: var(--rs-orange);
}

.ts-row.is-shown .ts-cell.is-skipped {
  fill: var(--rs-text-faint);
  opacity: 0.55;
}

.rv-stage svg .ts-count {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
  opacity: 0;
  transition: opacity 0.3s ease;
}

.rv-stage svg .ts-row.is-shown .ts-count {
  opacity: 1;
}

.rv-stage svg .ts-exit {
  font-size: 12px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .ts-row.is-shown .ts-exit {
  fill: var(--rs-green-deep);
  font-weight: 700;
}

.rv-stage svg .ts-key text {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .ts-cell,
  .rv-stage svg .ts-count {
    transition: none !important;
  }
}
</style>
