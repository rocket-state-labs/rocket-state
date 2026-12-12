<script setup lang="ts">
/**
 * What runs on one dispatch: twenty small dots for the components that show other fields and a
 * large one for the cart's count, once for Redux Toolkit with React Redux and once for pods. A
 * dot that ran its selector flashes pale; the one that rendered turns orange. The counts under
 * each row are the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DispatchWorkData } from './visuals.ts';

const props = defineProps<{ data: DispatchWorkData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const ROWS = [
  { title: 'Redux Toolkit and React Redux', top: 30, step: 1 },
  { title: 'Pods', top: 150, step: 2 },
];
const dotX = (index: number) => 14 + (index % 10) * 26;
const dotY = (top: number, index: number) => top + 22 + Math.floor(index / 10) * 26;

/** A row is told at its own step and keeps what it showed after it. */
const isTold = (step: number, rowIndex: number) => step >= ROWS[rowIndex].step;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 262" role="img" :aria-label="data.alt" class="rtk-work">
      <g v-for="(row, rowIndex) in ROWS" :key="row.title" class="rtk-work-row" :class="{ 'is-quiet': step >= 1 && step < 3 && step !== row.step }">
        <text class="rv-quiet" x="0" :y="row.top - 8">{{ row.title }}</text>
        <circle
          v-for="index in data.fields"
          :key="index"
          class="rtk-field"
          :class="{ 'is-read': isTold(step, rowIndex) && data.rows[rowIndex].fieldReads >= index, 'is-flash': step === row.step && data.rows[rowIndex].fieldReads >= index }"
          :cx="dotX(index - 1)"
          :cy="dotY(row.top, index - 1)"
          r="7"
        />
        <text class="rtk-work-label" x="0" :y="row.top + 84">field readers</text>
        <circle class="rtk-count" :class="{ 'is-rendered': isTold(step, rowIndex) && data.rows[rowIndex].countRenders > 0 }" cx="322" :cy="row.top + 35" r="20" />
        <text class="rtk-work-label" x="322" :y="row.top + 84" text-anchor="middle">count</text>
        <g class="rv-fade" :class="{ 'is-hidden': !isTold(step, rowIndex) }">
          <text class="rtk-tally" x="392" :y="row.top + 32">{{ data.rows[rowIndex].fieldReads }}</text>
          <text class="rtk-tally-word" x="426" :y="row.top + 32">field reads</text>
          <text class="rtk-tally" x="392" :y="row.top + 62">{{ data.rows[rowIndex].countRenders + data.rows[rowIndex].fieldRenders }}</text>
          <text class="rtk-tally-word" x="426" :y="row.top + 62">{{ data.rows[rowIndex].countRenders + data.rows[rowIndex].fieldRenders === 1 ? 'render' : 'renders' }}</text>
        </g>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rtk-work-row {
  transition: opacity 0.4s ease;
}

.rtk-work-row.is-quiet {
  opacity: 0.45;
}

.rtk-field {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.rtk-field.is-read {
  fill: var(--rs-flash-soft);
  stroke: var(--rs-text-faint);
  stroke-dasharray: 3 2;
}

.rtk-field.is-flash {
  animation: rtk-flash 1.1s ease-out both;
}

@keyframes rtk-flash {
  0% {
    fill: var(--rs-flash);
  }
}

.rtk-count {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.rtk-count.is-rendered {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.rv-stage svg .rtk-work-label {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .rtk-tally {
  font-family: var(--rs-font-display);
  font-size: 22px;
  font-weight: 600;
}

.rv-stage svg .rtk-tally-word {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .rtk-work-row,
  .rtk-field,
  .rtk-count {
    transition: none;
  }

  .rtk-field.is-flash {
    animation: none;
  }
}
</style>
