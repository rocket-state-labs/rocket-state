<script setup lang="ts">
/**
 * Every stored benchmark row against Zustand, the rows where Zustand's mean is lower drawn as large as those
 * it wins: a pair of bars per row (Rocket State orange, Zustand grey), each row scaled to its own
 * larger mean, the report's verdict at its end, in four groups. Then what each library adds to the
 * same app, in gzip. Read from `benchmarks/comparison.json`, which `pnpm bench:report` writes.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { BenchRow } from './figures.ts';
import type { ScorecardData } from './visuals.ts';

const props = defineProps<{ data: ScorecardData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const GROUPS: Array<{ kinds: Array<BenchRow['kind']>; heading: string; step: number }> = [
  { kinds: ['duration'], heading: 'Speed', step: 0 },
  { kinds: ['memory'], heading: 'Memory', step: 1 },
  { kinds: ['startup'], heading: 'Startup', step: 2 },
  { kinds: ['size'], heading: 'Size', step: 2 },
];
/** Two names of the report too long for the column, said shorter. */
const SHORTER: Record<string, string> = {
  'update every 10th row for 1k rows (5 cycles)': 'update 10th row, 5 cycles',
  'creating/clearing 1k rows (5 cycles)': 'create and clear, 5 cycles',
};
const BARS = { x: 214, width: 300 };
const ROW_HEIGHT = 18;
const HEADING_HEIGHT = 26;

interface Placed {
  heading: string;
  step: number;
  y: number;
  rows: Array<BenchRow & { y: number }>;
}

/** Each group under the one before, its rows under its heading. */
const placed = computed<Placed[]>(() => {
  let y = 36;
  return GROUPS.map((group) => {
    const headingY = y;
    y += HEADING_HEIGHT;
    const rows = props.data.rows
      .filter((row) => group.kinds.includes(row.kind))
      .map((row) => {
        const at = { ...row, y };
        y += ROW_HEIGHT;
        return at;
      });
    y += 4;
    return { heading: group.heading, step: group.step, y: headingY, rows };
  });
});

const addedY = computed(() => {
  const last = placed.value[placed.value.length - 1];
  return last.rows[last.rows.length - 1].y + 56;
});
const height = computed(() => addedY.value + 74);

const widthOf = (value: number, row: BenchRow) => (value / Math.max(row.rocket, row.zustand)) * BARS.width;
const addedMax = computed(() => Math.max(props.data.added.rocket, props.data.added.zustand));

function verdictOf(row: BenchRow): string {
  if (row.verdict === 'behind (within noise)') return 'Zustand lower, noise';
  if (row.verdict === 'behind') return 'Zustand lower';
  return row.verdict;
}

/** A group is lit at its own step and stays shown after it; groups not reached yet are faint. */
function groupClass(step: number, group: Placed): Record<string, boolean> {
  return { 'is-ahead': step < group.step, 'is-current': step === group.step };
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg :viewBox="`0 0 640 ${height}`" role="img" :aria-label="data.alt" class="zs-score">
      <rect class="zs-key is-rocket" x="0" y="6" width="14" height="6" rx="3" />
      <text class="zs-key-word" x="20" y="13">Rocket State</text>
      <rect class="zs-key is-zustand" x="120" y="6" width="14" height="6" rx="3" />
      <text class="zs-key-word" x="140" y="13">Zustand</text>
      <text class="zs-key-word" x="640" y="13" text-anchor="end">lower is better, each row to its own scale</text>

      <g v-for="group in placed" :key="group.heading" class="zs-group" :class="groupClass(step, group)">
        <text class="zs-heading" x="0" :y="group.y + 16">{{ group.heading }}</text>
        <line class="rv-rule" :x1="70" :x2="640" :y1="group.y + 12" :y2="group.y + 12" />
        <g v-for="row in group.rows" :key="row.id">
          <text class="zs-name" x="0" :y="row.y + 11">{{ SHORTER[row.name] ?? row.name }}</text>
          <rect class="zs-bar is-rocket" :x="BARS.x" :y="row.y + 1" :width="widthOf(row.rocket, row)" height="5.5" rx="2.75" />
          <rect class="zs-bar is-zustand" :x="BARS.x" :y="row.y + 8.5" :width="widthOf(row.zustand, row)" height="5.5" rx="2.75" />
          <text class="zs-verdict" :class="{ 'is-ahead-verdict': row.verdict === 'ahead' }" x="640" :y="row.y + 11" text-anchor="end">{{ verdictOf(row) }}</text>
        </g>
      </g>

      <g class="zs-group" :class="{ 'is-ahead': step < 3, 'is-current': step === 3 }">
        <text class="zs-heading" x="0" :y="addedY - 8">Added to the same app, gzip</text>
        <line class="rv-rule" x1="200" x2="640" :y1="addedY - 12" :y2="addedY - 12" />
        <text class="zs-name" x="0" :y="addedY + 18">Rocket State</text>
        <rect class="zs-bar is-rocket" :x="BARS.x" :y="addedY + 9" :width="(data.added.rocket / addedMax) * BARS.width" height="12" rx="6" />
        <text class="zs-verdict" x="640" :y="addedY + 19" text-anchor="end">{{ data.added.rocket.toLocaleString('en-US') }} B</text>
        <text class="zs-name" x="0" :y="addedY + 44">Zustand</text>
        <rect class="zs-bar is-zustand" :x="BARS.x" :y="addedY + 35" :width="Math.max((data.added.zustand / addedMax) * BARS.width, 2)" height="12" rx="6" />
        <text class="zs-verdict" x="640" :y="addedY + 45" text-anchor="end">{{ data.added.zustand.toLocaleString('en-US') }} B</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.zs-group {
  transition: opacity 0.4s ease;
}

.zs-group.is-ahead {
  opacity: 0.22;
}

.rv-stage svg .zs-heading {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
}

.rv-stage svg .zs-group.is-current .zs-heading {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .zs-name,
.rv-stage svg .zs-key-word {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.zs-bar.is-rocket,
.zs-key.is-rocket {
  fill: var(--rs-orange);
}

.zs-bar.is-zustand,
.zs-key.is-zustand {
  fill: var(--rs-text-ghost);
  opacity: 0.6;
}

.rv-stage svg .zs-verdict {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .zs-verdict.is-ahead-verdict {
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .zs-group {
    transition: none;
  }
}
</style>
