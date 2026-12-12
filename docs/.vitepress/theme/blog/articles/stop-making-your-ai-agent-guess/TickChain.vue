<script setup lang="ts">
/**
 * Where did the tick get lost: the browser, the store and the page in a row, and the one reading
 * that clears or names each. The event reached the store, the store holds the right value, and the
 * page still shows the old total. Every reading is the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { EXPRESS, EXPRESS_CHANGE, STATE, TOTALS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const BOX = { width: 176, height: 92, y: 34 };
const X = [0, 232, 464];
const middle = BOX.y + BOX.height / 2;
const wireOne = `M${X[0] + BOX.width} ${middle} L${X[1]} ${middle}`;
const wireTwo = `M${X[1] + BOX.width} ${middle} L${X[2]} ${middle}`;

const CHIPS = [
  { x: X[0] + BOX.width / 2, text: `${EXPRESS.action?.type}`, state: 'right', from: 0 },
  { x: X[1] + BOX.width / 2, text: `express: ${String(STATE['Order.express'])}`, state: 'right', from: 1 },
  { x: X[2] + BOX.width / 2, text: `screen: ${TOTALS.after}`, state: 'wrong', from: 2 },
];
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" viewBox="0 0 640 214" role="img" :aria-label="data.alt">
        <VisualWire :d="wireOne" :state="'lit'" :pulse="step === 0" :beat="step" />
        <VisualWire :d="wireTwo" :state="step >= 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />

        <g class="tc-box" :class="{ 'is-lit': step === 0 }">
          <rect :x="X[0]" :y="BOX.y" :width="BOX.width" :height="BOX.height" rx="12" />
          <text class="tc-label" :x="X[0] + 16" :y="BOX.y + 24">browser</text>
          <rect class="tc-check" :x="X[0] + 16" :y="BOX.y + 46" width="16" height="16" rx="3" />
          <path class="tc-tick" :d="`M${X[0] + 19.5} ${BOX.y + 54.5} l3.5 3.5 l6 -7`" />
          <text class="tc-value" :x="X[0] + 40" :y="BOX.y + 59">Express shipping</text>
        </g>

        <g class="tc-box" :class="{ 'is-lit': step === 1, 'is-right': step >= 1 }">
          <rect :x="X[1]" :y="BOX.y" :width="BOX.width" :height="BOX.height" rx="12" />
          <text class="tc-label" :x="X[1] + 16" :y="BOX.y + 24">store: Order</text>
          <text class="tc-value" :x="X[1] + 16" :y="BOX.y + 52">express: {{ String(STATE['Order.express']) }}</text>
          <text class="tc-value" :x="X[1] + 16" :y="BOX.y + 72">quantity: {{ STATE['Order.quantity'] }}</text>
        </g>

        <g class="tc-box" :class="{ 'is-wrong': step >= 2 }">
          <rect :x="X[2]" :y="BOX.y" :width="BOX.width" :height="BOX.height" rx="12" />
          <text class="tc-label" :x="X[2] + 16" :y="BOX.y + 24">page</text>
          <text class="tc-total" :x="X[2] + 16" :y="BOX.y + 64">{{ TOTALS.after }}</text>
        </g>

        <text class="tc-note" :x="(X[0] + BOX.width + X[1]) / 2" :y="middle - 10" text-anchor="middle">click</text>
        <text class="tc-note" :x="(X[1] + BOX.width + X[2]) / 2" :y="middle - 10" text-anchor="middle">total</text>

        <g
          v-for="chip in CHIPS"
          :key="chip.text"
          class="tc-chip rc-fade"
          :class="[`is-${chip.state}`, { 'is-shown': step >= chip.from }]"
        >
          <rect :x="chip.x - chip.text.length * 3.6 - 14" y="150" :width="chip.text.length * 7.2 + 28" height="26" rx="13" />
          <text :x="chip.x" y="167" text-anchor="middle">{{ chip.text }}</text>
        </g>
        <text class="tc-note rc-fade" :class="{ 'is-shown': step >= 0 }" :x="X[0] + BOX.width / 2" y="200" text-anchor="middle">
          {{ EXPRESS_CHANGE.path }} {{ String(EXPRESS_CHANGE.before) }} → {{ String(EXPRESS_CHANGE.after) }}
        </text>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rc-chart {
  display: block;
  width: 100%;
  height: auto;
  min-width: 560px;
}

.rc-chart text {
  font-family: var(--rs-font-mono);
}

.rc-scroll {
  overflow-x: auto;
}

.rc-source {
  margin: 10px 0 0;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--rs-text-faint);
  text-align: center;
}

.rc-fade {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.rc-fade.is-shown {
  opacity: 1;
}

.tc-box rect:first-child {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.4s ease,
    fill 0.4s ease;
}

.tc-box.is-lit rect:first-child {
  stroke: var(--rs-text);
}

.tc-box.is-right rect:first-child {
  stroke: var(--rs-green);
}

.tc-box.is-wrong rect:first-child {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 2;
}

.tc-label {
  font-size: 10.5px;
  letter-spacing: 0.06em;
  fill: var(--rs-text-faint);
}

.tc-value {
  font-size: 12.5px;
  fill: var(--rs-text);
}

.tc-check {
  fill: var(--rs-orange);
}

.tc-tick {
  fill: none;
  stroke: #16181c;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rc-chart .tc-total {
  font-family: var(--rs-font-display);
  font-size: 22px;
  font-weight: 600;
  fill: var(--rs-text);
  transition: fill 0.4s ease;
}

.tc-box.is-wrong .tc-total {
  fill: var(--rs-orange-deep);
}

.tc-note {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.tc-chip rect {
  stroke-width: 1.2;
}

.tc-chip text {
  font-size: 11.5px;
  font-weight: 600;
}

.tc-chip.is-right rect {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.tc-chip.is-right text {
  fill: var(--rs-green-deep);
}

.tc-chip.is-wrong rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.tc-chip.is-wrong text {
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .rc-chart * {
    transition: none !important;
  }
}
</style>
