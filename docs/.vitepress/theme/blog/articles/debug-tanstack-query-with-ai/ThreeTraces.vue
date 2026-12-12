<script setup lang="ts">
/**
 * Three faults, three traces: the same badge for a refused reservation, an invalidation that
 * matched nothing and a refetch that answered the old count, and beside each the events its own
 * run returned for the click, in order, drawn by the lane each is on. Every row is a run of the
 * capture; a step only shows, lights or dims what is already in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { badgeOf, laneOf, LAGGING, RUNS, SOLD_OUT, TYPO, type CacheEvent, type Lane } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** A chip's words: the action, and for a tracked call how many queries it matched. */
function chipOf(event: CacheEvent): string {
  if (event.action?.matched !== undefined) return `matched: ${event.action.matched}`;
  if (event.action?.type === 'error') {
    const error = (event.changes ?? []).find((change) => change.path.endsWith('.error'))?.after;
    return `error ${String(error ?? '').replace(/^Error: /, '')}`;
  }
  return event.action?.type ?? '';
}

const CHAR = 6.1;
const STRIP_LEFT = 196;
const ROW_TOP = 58;
const ROW_HEIGHT = 58;

function chipsOf(events: CacheEvent[]): Array<{ text: string; lane: Lane; x: number; width: number; isCulprit: boolean }> {
  let x = STRIP_LEFT;
  return events
    .filter((event) => event.action?.type !== 'added')
    .map((event) => {
      const text = chipOf(event);
      const width = text.length * CHAR + 16;
      const chip = { text, lane: laneOf(event), x, width, isCulprit: event.action?.matched === 0 };
      x += width + 6;
      return chip;
    });
}

const ROWS = [
  { fault: 'refused', run: RUNS.soldOut, chips: chipsOf(SOLD_OUT) },
  { fault: 'matched nothing', run: RUNS.typo, chips: chipsOf(TYPO) },
  { fault: 'old count', run: RUNS.lagging, chips: chipsOf(LAGGING) },
];

const LEGEND: Array<{ lane: Lane; text: string }> = [
  { lane: 'mutations', text: 'mutation' },
  { lane: 'calls', text: 'tracked call' },
  { lane: 'stock', text: 'stock query' },
];
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="tq-traces" :viewBox="`0 0 640 ${ROW_TOP + ROWS.length * ROW_HEIGHT}`" role="img" :aria-label="data.alt">
      <text class="rv-quiet" x="0" y="14">Fault</text>
      <text class="rv-quiet" x="128" y="14">Badge</text>
      <text class="rv-quiet" :x="STRIP_LEFT" y="14">What the cache reported</text>
      <g v-for="(item, index) in LEGEND" :key="item.lane" :transform="`translate(${STRIP_LEFT + index * 120} 26)`">
        <rect width="14" height="12" rx="4" class="tq-chip" :class="`is-${item.lane}`" />
        <text x="20" y="10" class="tq-legend">{{ item.text }}</text>
      </g>

      <g
        v-for="(row, index) in ROWS"
        :key="row.fault"
        class="tq-row"
        :class="{ 'is-quiet': step === 2 && index !== 1, 'is-lit': step === 2 && index === 1 }"
      >
        <text x="0" :y="ROW_TOP + index * ROW_HEIGHT + 22" class="tq-fault">{{ row.fault }}</text>
        <g class="tq-screen">
          <rect x="128" :y="ROW_TOP + index * ROW_HEIGHT + 4" width="48" height="28" rx="7" />
          <text x="152" :y="ROW_TOP + index * ROW_HEIGHT + 23" text-anchor="middle">{{ badgeOf(row.run) }}</text>
        </g>
        <g class="tq-strip" :class="{ 'is-shown': step >= 1 }">
          <g v-for="chip in row.chips" :key="`${chip.x}`">
            <rect :x="chip.x" :y="ROW_TOP + index * ROW_HEIGHT + 6" :width="chip.width" height="24" rx="12" class="tq-chip" :class="[`is-${chip.lane}`, { 'is-culprit': chip.isCulprit && step === 2 }]" />
            <text :x="chip.x + chip.width / 2" :y="ROW_TOP + index * ROW_HEIGHT + 22" text-anchor="middle" class="tq-chip-text">{{ chip.text }}</text>
          </g>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.tq-row {
  transition: opacity 0.4s ease;
}

.tq-row.is-quiet {
  opacity: 0.35;
}

.rv-stage svg .tq-fault {
  font-family: var(--rs-font-body);
  font-size: 13px;
  font-weight: 600;
}

.rv-stage svg .tq-row.is-lit .tq-fault {
  fill: var(--rs-orange-deep);
}

.tq-screen rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.rv-stage svg .tq-screen text {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 700;
}

.tq-strip {
  opacity: 0.15;
  transition: opacity 0.45s ease;
}

.tq-strip.is-shown {
  opacity: 1;
}

.tq-chip {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}

.tq-chip.is-calls {
  stroke-dasharray: 3 3;
  stroke: var(--rs-text-muted);
}

.tq-chip.is-stock {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-text-muted);
}

.tq-chip.is-culprit {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-dasharray: none;
}

.rv-stage svg .tq-chip-text {
  font-size: 10px;
}

.rv-stage svg .tq-legend {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .tq-row,
  .tq-strip,
  .tq-chip {
    transition: none;
  }
}
</style>
