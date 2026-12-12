<script setup lang="ts">
/**
 * A burst of cart additions, each its own event, under one context and under the setups that
 * render one reader. A tick for each addition fills along the top of each panel, and three
 * counters say how many times each reader rendered, as the capture counted them (`renders.tsx`,
 * the burst). The ticks fill one after another by their own delay; under reduced motion each step
 * shows its end at once.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { BURST_ADDITIONS, BURST_ONE_CONTEXT, BURST_PODS, READERS, rendersOf, setupOf } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** One addition's counts: what the single cart write rendered in each setup. */
const ONE_CART_WRITE = [setupOf('cart', '1'), setupOf('cart', '7')];

const PANELS = [
  { name: 'One context', burst: BURST_ONE_CONTEXT, single: ONE_CART_WRITE[0], top: 10 },
  { name: 'Split contexts, Zustand, pods', burst: BURST_PODS, single: ONE_CART_WRITE[1], top: 142 },
];

const TICK_LEFT = 16;
const TICK_SPACE = 608 / BURST_ADDITIONS;

/** How many additions each step has made: one, then all of them. */
const additionsAt = (step: number) => (step === 0 ? 1 : BURST_ADDITIONS);

function countAt(panel: (typeof PANELS)[number], reader: number, step: number): number {
  return step === 0 ? panel.single.readers[reader] : panel.burst.readers[reader];
}

function totalAt(panel: (typeof PANELS)[number], step: number): number {
  return step === 0 ? rendersOf(panel.single) : rendersOf(panel.burst);
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 272" role="img" :aria-label="data.alt" class="ctx-burst">
      <g v-for="panel in PANELS" :key="panel.name" :transform="`translate(0 ${panel.top})`">
        <rect class="ctx-panel" x="0.5" y="0.5" width="639" height="120" rx="10" />
        <text class="ctx-panel-name" x="16" y="24">{{ panel.name }}</text>
        <text class="rv-quiet" x="624" y="24" text-anchor="end">cart additions: {{ additionsAt(step) }}</text>
        <rect
          v-for="addition in BURST_ADDITIONS"
          :key="addition"
          class="ctx-tick"
          :class="{ 'is-on': addition <= additionsAt(step) }"
          :x="TICK_LEFT + (addition - 1) * TICK_SPACE"
          y="36"
          :width="TICK_SPACE - 1.6"
          height="12"
          rx="1"
          :style="{ transitionDelay: step === 1 ? `${addition * 14}ms` : '0ms' }"
        />
        <g v-for="(reader, index) in READERS" :key="reader" :transform="`translate(${16 + index * 150} 62)`">
          <rect class="ctx-counter" :class="{ 'is-on': countAt(panel, index, step) > 0 }" width="138" height="44" rx="8" />
          <text class="ctx-counter-name" x="12" y="17">{{ reader }}</text>
          <text :key="`${step}-${index}`" class="ctx-counter-value" :class="{ 'is-on': countAt(panel, index, step) > 0 }" x="12" y="36">
            {{ countAt(panel, index, step) }}
          </text>
        </g>
        <g transform="translate(486 62)">
          <text class="rv-quiet" x="138" y="17" text-anchor="end">reader renders</text>
          <text :key="step" class="ctx-total" :class="{ 'is-lit': step === 2 }" x="138" y="40" text-anchor="end">
            {{ totalAt(panel, step) }}
          </text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.ctx-panel {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.rv-stage svg .ctx-panel-name {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
  fill: var(--rs-text);
}

.ctx-tick {
  fill: var(--rs-border);
  transition: fill 0.25s ease;
}

.ctx-tick.is-on {
  fill: var(--rs-orange);
}

.ctx-counter {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.3s ease,
    fill 0.3s ease;
}

.ctx-counter.is-on {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
}

.rv-stage svg .ctx-counter-name {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .ctx-counter-value {
  font-family: var(--rs-font-display);
  font-size: 17px;
  font-weight: 600;
  fill: var(--rs-text-faint);
  animation: rv-arrive 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rv-stage svg .ctx-counter-value.is-on {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .ctx-total {
  font-family: var(--rs-font-display);
  font-size: 22px;
  font-weight: 700;
  fill: var(--rs-text);
  transition: fill 0.3s ease;
  animation: rv-arrive 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rv-stage svg .ctx-total.is-lit {
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .ctx-tick,
  .ctx-counter,
  .rv-stage svg .ctx-total {
    transition: none !important;
  }

  .rv-stage svg .ctx-counter-value,
  .rv-stage svg .ctx-total {
    animation: none;
  }
}
</style>
