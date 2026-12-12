<script setup lang="ts">
/**
 * The seven setups, one row each: the provider at the left, a wire to each of the three readers
 * and the footer, and how many renders the write caused at the right. A reader lights when it
 * rendered for the step's write, as the capture counted it (`renders.mjs`); setup 4 lights the
 * memo child under a reader too. Nothing moves but colour, and the wires' pulse.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { READERS, rendersOf, writeOf, type SetupCounts } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** Each step's write, and whether it is about the setups that render one reader. */
const STEP_WRITES = [
  { write: 'cart', focusSplit: false },
  { write: 'route', focusSplit: false },
  { write: 'cart', focusSplit: true },
];

const SHORT_NAMES: Record<string, string> = {
  '1': 'One context',
  '2': '+ useMemo value',
  '3': '+ React.memo readers',
  '4': '+ React.memo child',
  '5': 'Split contexts',
  '6': 'Zustand selectors',
  '7': 'Pods, field reads',
};

const WRITE_NAMES: Record<string, string> = {
  cart: 'write: an item added to the cart',
  route: 'write: none (the provider renders for a route)',
};

const ROW_TOP = 46;
const ROW_HEIGHT = 34;
const PROVIDER_X = 170;
const CHIP_X = [204, 288, 372, 456];
const CHIP_WIDTH = 78;
const CHIP_NAMES = [...READERS, 'Footer'];

const rowY = (index: number) => ROW_TOP + index * ROW_HEIGHT;

function setupsAt(step: number): SetupCounts[] {
  return writeOf(STEP_WRITES[step].write).setups;
}

function chipCount(setup: SetupCounts, chip: number): number {
  return chip < 3 ? setup.readers[chip] : setup.footer;
}

function rowClass(step: number, setup: SetupCounts): Record<string, boolean> {
  const isSplit = Number(setup.id) >= 5;
  return {
    'is-quiet': STEP_WRITES[step].focusSplit && !isSplit,
    'is-focus': STEP_WRITES[step].focusSplit && isSplit,
  };
}

function wirePath(index: number, chip: number): string {
  const y = rowY(index);
  const x = CHIP_X[chip];
  return `M${PROVIDER_X + 6} ${y} C${PROVIDER_X + 22} ${y} ${x - 18} ${y} ${x} ${y}`;
}

function countText(setup: SetupCounts): string {
  const renders = rendersOf(setup);
  return renders === 1 ? '1 render' : `${renders} renders`;
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 290" role="img" :aria-label="data.alt" class="ctx-setups">
      <text class="rv-quiet" x="0" y="14">setup</text>
      <text class="rv-quiet" x="170" y="14" text-anchor="middle">provider</text>
      <text v-for="(name, chip) in CHIP_NAMES" :key="name" class="rv-quiet" :x="CHIP_X[chip] + CHIP_WIDTH / 2" y="14" text-anchor="middle">
        {{ chip === 3 ? 'footer' : 'reader' }}
      </text>
      <text class="rv-quiet" x="640" y="14" text-anchor="end">renders</text>
      <text :key="step" class="ctx-write" x="0" y="32">{{ WRITE_NAMES[STEP_WRITES[step].write] }}</text>
      <g v-for="(setup, index) in setupsAt(step)" :key="setup.id" class="ctx-row" :class="rowClass(step, setup)">
        <text class="ctx-setup-id" x="0" :y="rowY(index) + 4">{{ setup.id }}</text>
        <text class="ctx-setup-name" x="16" :y="rowY(index) + 4">{{ SHORT_NAMES[setup.id] }}</text>
        <VisualWire
          v-for="chip in 4"
          :key="`${setup.id}-${chip}`"
          :d="wirePath(index, chip - 1)"
          :state="chipCount(setup, chip - 1) > 0 ? 'lit' : 'idle'"
          :pulse="chipCount(setup, chip - 1) > 0"
          :beat="step"
          :delay="index * 70"
        />
        <circle class="ctx-provider" :cx="PROVIDER_X" :cy="rowY(index)" r="6" />
        <g v-for="(name, chip) in CHIP_NAMES" :key="name" class="ctx-chip" :class="{ 'is-on': chipCount(setup, chip) > 0, 'is-footer': chip === 3 }">
          <rect :x="CHIP_X[chip]" :y="rowY(index) - 11" :width="CHIP_WIDTH" height="22" rx="11" />
          <text :x="CHIP_X[chip] + CHIP_WIDTH / 2" :y="rowY(index) + 4" text-anchor="middle">{{ name }}</text>
          <rect
            v-if="setup.memoChildren !== undefined && chip < 3"
            class="ctx-memo-child"
            :class="{ 'is-on': setup.memoChildren[chip] > 0 }"
            :x="CHIP_X[chip] + 14"
            :y="rowY(index) + 13"
            :width="CHIP_WIDTH - 28"
            height="3"
            rx="1.5"
          />
        </g>
        <text class="ctx-count" :class="{ 'is-on': rendersOf(setup) > 0 }" x="640" :y="rowY(index) + 4" text-anchor="end">
          {{ countText(setup) }}
        </text>
      </g>
      <text class="rv-quiet" x="204" y="286">the bar under a reader: its React.memo child rendered</text>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg.ctx-setups {
  max-width: 640px;
}

.rv-stage svg .ctx-write {
  font-size: 11px;
  fill: var(--rs-orange-deep);
  animation: rv-arrive 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.ctx-row {
  transition: opacity 0.4s ease;
}

.ctx-row.is-quiet {
  opacity: 0.38;
}

.rv-stage svg .ctx-setup-id {
  font-size: 11px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .ctx-setup-name {
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  fill: var(--rs-text);
}

.rv-stage svg .ctx-row.is-focus .ctx-setup-name {
  font-weight: 600;
  fill: var(--rs-orange-deep);
}

.ctx-provider {
  fill: var(--rs-paper);
  stroke: var(--rs-text-muted);
  stroke-width: 1.5;
}

.ctx-chip rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  stroke-width: 1;
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.rv-stage svg .ctx-chip text {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
  transition: fill 0.35s ease;
}

.ctx-chip.is-on rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 1.4;
}

.rv-stage svg .ctx-chip.is-on text {
  fill: var(--rs-orange-deep);
}

.ctx-chip.is-footer rect {
  stroke-dasharray: 3 3;
}

.ctx-memo-child {
  fill: var(--rs-border);
  transition: fill 0.35s ease;
}

.ctx-memo-child.is-on {
  fill: var(--rs-orange);
}

.rv-stage svg .ctx-count {
  font-size: 11.5px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .ctx-count.is-on {
  fill: var(--rs-text);
  font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
  .ctx-row,
  .ctx-chip rect,
  .ctx-chip text,
  .ctx-memo-child {
    transition: none;
  }

  .rv-stage svg .ctx-write {
    animation: none;
  }
}
</style>
