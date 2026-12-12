<script setup lang="ts">
/**
 * How big is each reply: the server's replies to one question, asked in every way, on a
 * logarithmic axis, with the server's default cap as a dashed line and the whole state as a
 * marker off the bars (never a reply). The sizes are the capture's; a step only shows or lights.
 */
import { DEFAULT_MOST_CHARACTERS } from '../../../../../../src/mcp/budget';
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { inWords } from '../capture.ts';
import { SIZES, WHOLE_STATE } from './story.ts';
import { BARS } from './visuals.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const AXIS = { left: 226, right: 600, top: 40, rowHeight: 24 };
const FLOOR = 2; // 100 characters
const CEILING = Math.log10(200000);
const xOf = (value: number) => AXIS.left + ((Math.log10(value) - FLOOR) / (CEILING - FLOOR)) * (AXIS.right - AXIS.left);
const bottom = AXIS.top + BARS.length * AXIS.rowHeight + 6;
const TICKS = [100, 1000, 10000, 100000];
const tickLabel = (value: number) => (value >= 1000 ? `${value / 1000}k` : String(value));

const bars = BARS.map((bar, index) => ({
  ...bar,
  size: SIZES[bar.name],
  y: AXIS.top + index * AXIS.rowHeight,
  width: xOf(SIZES[bar.name]) - AXIS.left,
}));
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="rs-sizes" viewBox="0 0 640 312" role="img" :aria-label="data.alt">
      <text class="rs-small" x="0" y="12">the call</text>
      <text class="rs-small" :x="AXIS.left" y="12">characters · log scale</text>

      <!-- The axis -->
      <line class="rs-axis" :x1="AXIS.left" :x2="AXIS.right" :y1="bottom" :y2="bottom" />
      <g v-for="tick in TICKS" :key="tick">
        <line class="rs-grid" :x1="xOf(tick)" :x2="xOf(tick)" :y1="AXIS.top - 6" :y2="bottom" />
        <text class="rs-tick" :x="xOf(tick)" :y="bottom + 16" text-anchor="middle">{{ tickLabel(tick) }}</text>
      </g>

      <!-- The server's cap -->
      <line class="rs-cap" :x1="xOf(DEFAULT_MOST_CHARACTERS)" :x2="xOf(DEFAULT_MOST_CHARACTERS)" :y1="AXIS.top - 8" :y2="bottom + 2" />
      <text class="rs-cap-label" :x="xOf(DEFAULT_MOST_CHARACTERS) - 6" :y="AXIS.top - 14" text-anchor="end">default maxChars, {{ inWords(DEFAULT_MOST_CHARACTERS) }}</text>

      <!-- The whole state, for scale: never a reply -->
      <g class="rs-whole">
        <rect :x="xOf(WHOLE_STATE) - 4" :y="AXIS.top - 4" width="8" :height="bottom - AXIS.top + 4" rx="2" />
        <text class="rs-small" :x="xOf(WHOLE_STATE) + 10" :y="bottom + 34" text-anchor="end">whole state, {{ inWords(WHOLE_STATE) }}: never a reply</text>
      </g>

      <g
        v-for="(bar, index) in bars"
        :key="bar.name"
        class="rs-bar"
        :class="{ 'is-answer': bar.isAnswer, 'is-shown': bar.isAnswer ? step >= 2 : step >= 1 }"
        :style="{ '--rs-order': index }"
      >
        <text class="rs-label" :x="AXIS.left - 10" :y="bar.y + 14" text-anchor="end">{{ bar.label }}</text>
        <rect class="rs-fill" :x="AXIS.left" :y="bar.y + 3" :width="bar.width" height="15" rx="3" />
        <text class="rs-value" :x="AXIS.left + bar.width + 6" :y="bar.y + 15">{{ inWords(bar.size) }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rs-sizes .rs-small,
.rs-sizes .rs-cap-label {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rs-sizes .rs-cap-label {
  fill: var(--rs-orange-deep);
  text-transform: none;
  letter-spacing: 0;
  font-size: 10.5px;
}

.rs-axis {
  stroke: var(--rs-border-strong);
}

.rs-grid {
  stroke: var(--rs-border);
  stroke-dasharray: 2 4;
}

.rs-sizes .rs-tick {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.rs-cap {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
}

.rs-whole rect {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-dasharray: 3 3;
}

.rs-bar {
  opacity: 0.16;
  transition: opacity 0.45s ease calc(var(--rs-order) * 70ms);
}

.rs-bar.is-shown {
  opacity: 1;
}

.rs-fill {
  fill: var(--rs-border-strong);
}

.rs-bar.is-answer .rs-fill {
  fill: var(--rs-orange);
}

.rs-sizes .rs-label {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.rs-sizes .rs-value {
  font-size: 10.5px;
  font-weight: 600;
}

.rs-sizes .rs-bar.is-answer .rs-value,
.rs-sizes .rs-bar.is-answer .rs-label {
  fill: var(--rs-orange-deep);
}
</style>
