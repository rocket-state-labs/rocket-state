<script setup lang="ts">
/**
 * One cancelled fetch in three eras of TanStack Query: before the first boundary the cache sends
 * an `error` action carrying a `CancelledError`; from it, a `setState` that puts the query back;
 * from the second, the same inside the cancelling call itself. All three arrive as one word in the
 * report. The boundaries are those the comment above TanStack Query's line gives
 * (`supported-versions.ts`); the handling is the adapter's `queryActions.ts`.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CANCELLED } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const ERAS = [
  { versions: `up to ${CANCELLED.lastError}`, signal: 'error action, CancelledError' },
  { versions: `${CANCELLED.putBack} and later`, signal: 'setState: the query put back' },
  { versions: `${CANCELLED.insideCall} and later`, signal: 'the same, inside cancelQueries' },
];
const laneY = (index: number) => 24 + index * 70;
const TAG = { x: 470, y: 94, width: 150, height: 44 };
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 232" role="img" :aria-label="data.alt" class="lessons-eras">
      <g v-for="(era, index) in ERAS" :key="era.versions" class="le-lane" :class="{ 'is-on': step === index, 'is-done': step > index }">
        <text class="le-versions" x="0" :y="laneY(index) + 16">{{ era.versions }}</text>
        <rect x="150" :y="laneY(index)" width="230" height="30" rx="7" />
        <text class="le-signal" x="164" :y="laneY(index) + 20">{{ era.signal }}</text>
        <VisualWire
          :d="`M380 ${laneY(index) + 15} C430 ${laneY(index) + 15} 420 ${TAG.y + TAG.height / 2} ${TAG.x} ${TAG.y + TAG.height / 2}`"
          :state="step >= index ? 'lit' : 'idle'"
          :pulse="step === index"
          :beat="step"
        />
      </g>
      <g class="le-tag" :class="{ 'is-on': step >= 0 }">
        <rect :x="TAG.x" :y="TAG.y" :width="TAG.width" :height="TAG.height" rx="22" />
        <text :x="TAG.x + TAG.width / 2" :y="TAG.y + 27" text-anchor="middle">cancelled</text>
      </g>
      <text class="rv-quiet" :x="TAG.x" :y="TAG.y + TAG.height + 20">what the adapter reports</text>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.le-lane {
  opacity: 0.4;
  transition: opacity 0.4s ease;
}

.le-lane.is-on,
.le-lane.is-done {
  opacity: 1;
}

.rv-stage svg .le-versions {
  font-size: 11px;
  fill: var(--rs-text);
}

.le-lane rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition: stroke 0.3s ease;
}

.le-lane.is-on rect {
  stroke: var(--rs-text);
}

.rv-stage svg .le-signal {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.le-tag rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.rv-stage svg .le-tag text {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .le-lane,
  .le-lane rect {
    transition: none;
  }
}
</style>
