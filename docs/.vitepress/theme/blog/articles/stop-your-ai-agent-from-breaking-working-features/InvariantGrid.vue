<script setup lang="ts">
/**
 * "One rule, every short sequence": every sequence of actions the invariant test tries, one cell
 * each, grouped by length, in the order the test tries them. On the changed cart the cells before
 * the first failure pass, the failing one lights orange, and the sequence it stands for is traced
 * under the grid. Every cell is in place from the first frame: a step only lights cells.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { ACTIONS, FAILED_EXPECTED, FAILED_INDEX, FAILED_SEQUENCE, FAILED_TOTAL } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const PER_ROW = 46;
const CELL = 9;
const GAP = 2.4;
const LEFT = 92;
const LENGTHS = [1, 2, 3, 4];

interface Cell {
  index: number;
  x: number;
  y: number;
}

/** The cells, block by block: the sequences of one action, then of two, and so on. */
const layout = (() => {
  const cells: Cell[] = [];
  const blocks: Array<{ length: number; count: number; y: number }> = [];
  let y = 6;
  let index = 0;
  for (const length of LENGTHS) {
    const count = ACTIONS.length ** length;
    blocks.push({ length, count, y });
    for (let place = 0; place < count; place += 1) {
      cells.push({ index, x: LEFT + (place % PER_ROW) * (CELL + GAP), y: y + Math.floor(place / PER_ROW) * (CELL + GAP) });
      index += 1;
    }
    y += Math.ceil(count / PER_ROW) * (CELL + GAP) + 10;
  }
  return { cells, blocks, bottom: y };
})();

const TRACE_Y = layout.bottom + 18;
const TRACE_WIDTH = 196;

function cellClass(step: number, index: number): string {
  if (step >= 2 && index === FAILED_INDEX) return 'is-failed';
  if (step >= 1 && index < FAILED_INDEX) return 'is-passed';
  if (step >= 2 && index > FAILED_INDEX) return 'is-unreached';
  return '';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="ig-grid" :viewBox="`0 0 640 ${TRACE_Y + 70}`" role="img" :aria-label="data.alt">
      <text v-for="block in layout.blocks" :key="block.length" class="ig-length" x="0" :y="block.y + 8">{{ block.length }} {{ block.length === 1 ? 'action' : 'actions' }}</text>
      <rect v-for="cell in layout.cells" :key="cell.index" class="ig-cell" :class="cellClass(step, cell.index)" :x="cell.x" :y="cell.y" :width="CELL" :height="CELL" rx="2" />

      <g class="ig-trace" :class="{ 'is-shown': step >= 2 }">
        <g v-for="(action, place) in FAILED_SEQUENCE" :key="place" class="ig-step" :class="{ 'is-broken': place === FAILED_SEQUENCE.length - 1 && step >= 3 }">
          <rect :x="place * (TRACE_WIDTH + 26)" :y="TRACE_Y" :width="TRACE_WIDTH" height="48" rx="10" />
          <text class="ig-action" :x="place * (TRACE_WIDTH + 26) + 14" :y="TRACE_Y + 20">{{ action }}</text>
          <text class="ig-result" :x="place * (TRACE_WIDTH + 26) + 14" :y="TRACE_Y + 37">
            {{ place === FAILED_SEQUENCE.length - 1 ? `total ${FAILED_TOTAL}, expected ${FAILED_EXPECTED}` : 'the rule holds' }}
          </text>
          <path v-if="place < FAILED_SEQUENCE.length - 1" class="ig-arrow" :d="`M${place * (TRACE_WIDTH + 26) + TRACE_WIDTH + 6} ${TRACE_Y + 24} h14`" />
        </g>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.ig-cell {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  stroke-width: 0.6;
  transition:
    fill 0.4s ease,
    opacity 0.4s ease;
}

.ig-cell.is-passed {
  fill: var(--rs-text-faint);
  stroke: none;
  opacity: 0.55;
}

.ig-cell.is-unreached {
  opacity: 0.35;
}

.ig-cell.is-failed {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.rv-stage svg .ig-length {
  font-size: 10.5px;
  letter-spacing: 0.04em;
  fill: var(--rs-text-faint);
}

.ig-trace {
  opacity: 0.18;
  transition: opacity 0.45s ease;
}

.ig-trace.is-shown {
  opacity: 1;
}

.ig-step rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.ig-step.is-broken rect {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.rv-stage svg .ig-action {
  font-size: 12px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .ig-result {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .ig-step.is-broken .ig-result {
  fill: var(--rs-orange);
}

.ig-arrow {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 1.4;
}
</style>
