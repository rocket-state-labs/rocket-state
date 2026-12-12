<script setup lang="ts">
/**
 * A batch, outside React: nine writes along a strip, and two rows of what a satellite that reads
 * the open count did. Without a batch it ran after every write and saw the count fall; inside
 * launchPods() it ran once, after the nine, and saw the end. The counts are the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { BatchData } from './visuals.ts';

const props = defineProps<{ data: BatchData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const WRITES = Array.from({ length: 9 }, (_, index) => index);
const xOf = (index: number) => 150 + index * 54;
const unbatched = computed(() => props.data.lines[0]);
const batched = computed(() => props.data.lines[1]);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 224" role="img" :aria-label="data.alt" class="rr-batch">
      <text class="rv-quiet" x="0" y="30">nine writes</text>
      <line class="rr-strip" x1="140" x2="626" y1="26" y2="26" />
      <rect v-for="index in WRITES" :key="index" class="rr-write" :class="{ 'is-lit': step === 0 }" :x="xOf(index) - 3" y="14" width="6" height="24" rx="3" />

      <g class="rr-lane" :class="{ 'is-quiet': step === 2 }">
        <text class="rr-lane-title" x="0" y="96">no batch</text>
        <text class="rr-lane-tally rv-fade" :class="{ 'is-hidden': step < 1 }" x="0" y="114">ran {{ unbatched?.runs }} times</text>
        <g v-for="(seen, index) in unbatched?.seen ?? []" :key="index" class="rv-fade" :class="{ 'is-hidden': step < 1 }">
          <line class="rr-drop" :x1="xOf(index)" :x2="xOf(index)" y1="40" y2="80" />
          <circle class="rr-mark" :cx="xOf(index)" cy="92" r="13" />
          <text class="rr-seen" :x="xOf(index)" y="96" text-anchor="middle">{{ seen }}</text>
        </g>
      </g>

      <g class="rr-lane" :class="{ 'is-quiet': step === 1 }">
        <text class="rr-lane-title" x="0" y="176">launchPods()</text>
        <text class="rr-lane-tally rv-fade" :class="{ 'is-hidden': step < 2 }" x="0" y="194">ran {{ batched?.runs }} time</text>
        <path class="rr-bracket rv-fade" :class="{ 'is-hidden': step < 2 }" :d="`M${xOf(0) - 12} 140 V132 H${xOf(8) + 12} V140`" />
        <g v-for="(seen, index) in batched?.seen ?? []" :key="index" class="rv-fade" :class="{ 'is-hidden': step < 2 }">
          <line class="rr-drop" :x1="xOf(8)" :x2="xOf(8)" y1="140" y2="160" />
          <circle class="rr-mark" :cx="xOf(8)" cy="172" r="13" />
          <text class="rr-seen" :x="xOf(8)" y="176" text-anchor="middle">{{ seen }}</text>
        </g>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rr-strip {
  stroke: var(--rs-border-strong);
}

.rr-write {
  fill: var(--rs-text-faint);
  transition: fill 0.4s ease;
}

.rr-write.is-lit {
  fill: var(--rs-orange);
}

.rr-lane {
  transition: opacity 0.4s ease;
}

.rr-lane.is-quiet {
  opacity: 0.35;
}

.rv-stage svg .rr-lane-title {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
}

.rv-stage svg .rr-lane-tally {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

.rr-drop {
  stroke: var(--rs-border-strong);
  stroke-dasharray: 3 3;
}

.rr-mark {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .rr-seen {
  font-family: var(--rs-font-display);
  font-size: 12px;
  font-weight: 600;
}

.rr-bracket {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

@media (prefers-reduced-motion: reduce) {
  .rr-write,
  .rr-lane {
    transition: none;
  }
}
</style>
