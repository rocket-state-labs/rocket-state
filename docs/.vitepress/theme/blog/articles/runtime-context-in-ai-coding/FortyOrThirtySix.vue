<script setup lang="ts">
/**
 * Forty or thirty-six: the same question read from two sources. At the left, what the code says
 * from its own starting values (the reducer run on its initial state); at the right, what the
 * running app reported after the click (the event, the cart, and on a small time axis the coupon
 * restored before the click). Every value is the capture's; a step only lights a part.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { INFERRED_TOTAL, RESTORED, STATIC_AFTER, STATIC_INITIAL, WITH_COUPON, shown } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const reading = WITH_COUPON;
const lines = [
  { label: 'initial state', value: `percentOff: ${shown(STATIC_INITIAL.percentOff)}, total: ${shown(STATIC_INITIAL.total)}` },
  { label: 'after added', value: `percentOff: ${shown(STATIC_AFTER.percentOff)}, total: ${shown(STATIC_AFTER.total)}` },
];
const clickMs = reading.added.msSinceSessionStart;
const restoredMs = RESTORED.msSinceSessionStart;
const AXIS = { from: 352, to: 626, y: 270 };
const atMs = (ms: number) => AXIS.from + ((AXIS.to - AXIS.from) * ms) / clickMs;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="ft-two" viewBox="0 0 640 300" role="img" :aria-label="data.alt">
      <text class="ft-head" x="0" y="14">reading the code</text>
      <text class="ft-head" x="336" y="14">reading the running app</text>
      <line class="ft-rule" x1="318" x2="318" y1="0" y2="296" />

      <!-- The code, from its own starting values -->
      <g class="ft-part is-shown" :class="{ 'is-current': step === 0 }">
        <rect class="ft-card" x="0" y="28" width="298" height="132" rx="10" />
        <text class="ft-small" x="14" y="50">static-reading.mjs</text>
        <g v-for="(line, index) in lines" :key="line.label">
          <text class="ft-label" x="14" :y="76 + index * 22">{{ line.label }}</text>
          <text class="ft-code" x="112" :y="76 + index * 22">{{ line.value }}</text>
        </g>
        <rect class="ft-inferred" x="8" y="114" width="282" height="34" rx="7" />
        <text class="ft-label" x="20" y="136">inferred total</text>
        <text class="ft-big" x="276" y="139" text-anchor="end">{{ INFERRED_TOTAL }}</text>
      </g>

      <!-- The app, when the user clicked -->
      <g class="ft-part" :class="{ 'is-shown': step >= 1, 'is-current': step === 1 }">
        <rect class="ft-card" x="336" y="28" width="304" height="68" rx="10" />
        <text class="ft-small" x="350" y="50">event · {{ reading.added.action?.type }}</text>
        <rect class="ft-observed" x="344" y="58" width="288" height="30" rx="7" />
        <text class="ft-code ft-strong" x="356" y="78">Shop.cart.total</text>
        <text class="ft-code ft-strong" x="620" y="78" text-anchor="end">
          {{ shown(reading.totalChange.before) }} → {{ shown(reading.totalChange.after) }}
        </text>
      </g>

      <!-- The value the code never states -->
      <g class="ft-part" :class="{ 'is-shown': step >= 2, 'is-current': step === 2 }">
        <rect class="ft-card" x="336" y="108" width="304" height="114" rx="10" />
        <text class="ft-small" x="350" y="130">get_state · Shop.cart</text>
        <text class="ft-code" x="356" y="154">coupon: {{ shown(reading.cart.coupon) }}</text>
        <rect class="ft-observed" x="344" y="164" width="190" height="26" rx="7" />
        <text class="ft-code ft-strong" x="356" y="182">percentOff: {{ shown(reading.cart.percentOff) }}</text>
        <text class="ft-code" x="356" y="204">total: {{ shown(reading.cart.total) }}</text>
      </g>

      <!-- It was restored before the click -->
      <g class="ft-part" :class="{ 'is-shown': step >= 3, 'is-current': step === 3 }">
        <path class="ft-arrow" :d="`M344 177 C 326 190, ${atMs(restoredMs) - 8} 232, ${atMs(restoredMs)} 262`" />
        <line class="ft-axis" :x1="AXIS.from" :x2="AXIS.to" :y1="AXIS.y" :y2="AXIS.y" />
        <circle class="ft-mark is-orange" :cx="atMs(restoredMs)" :cy="AXIS.y" r="5" />
        <circle class="ft-mark" :cx="atMs(clickMs)" :cy="AXIS.y" r="5" />
        <text class="ft-small" :x="atMs(restoredMs)" :y="AXIS.y + 22">{{ restoredMs }} ms · {{ RESTORED.action?.type }}</text>
        <text class="ft-small" :x="atMs(clickMs)" :y="AXIS.y - 12" text-anchor="end">{{ clickMs }} ms · click</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.ft-two .ft-head,
.ft-two .ft-small,
.ft-two .ft-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.ft-two .ft-small {
  text-transform: none;
  letter-spacing: 0.02em;
  font-size: 10.5px;
}

.ft-rule {
  stroke: var(--rs-border);
}

.ft-card {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.ft-two .ft-code {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.ft-two .ft-strong {
  fill: var(--rs-text);
  font-weight: 600;
}

.ft-two .ft-big {
  font-family: var(--rs-font-display);
  font-size: 22px;
  font-weight: 700;
}

.ft-inferred {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-text-faint);
  stroke-dasharray: 4 3;
}

.ft-observed {
  fill: none;
  stroke: none;
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.ft-part {
  opacity: 0.16;
  transition: opacity 0.45s ease;
}

.ft-part.is-shown {
  opacity: 0.6;
}

.ft-part.is-current {
  opacity: 1;
}

.ft-part.is-current .ft-observed {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.ft-part.is-current .ft-inferred {
  stroke: var(--rs-text);
}

.ft-arrow {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.5;
  stroke-dasharray: 3 3;
}

.ft-axis {
  stroke: var(--rs-border-strong);
}

.ft-mark {
  fill: var(--rs-paper);
  stroke: var(--rs-text-muted);
  stroke-width: 1.5;
}

.ft-mark.is-orange {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}
</style>
