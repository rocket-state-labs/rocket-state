<script setup lang="ts">
/**
 * "The click and the silence": two lanes, one per store, on one moment. The click writes to the
 * cart; the checkout's lane stays empty until the wait times out; under them, what the panel shows
 * beside the total worked out on paper. Everything is in place from the first frame.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CHECKOUT_ONLY, CLICK, FACTS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LANE_X = 140;
const CLICK_X = 370;
const CART_Y = 64;
const CHECKOUT_Y = 140;
const change = CLICK.changes?.[0];
const changeText = `${(change?.path ?? '').replace(/^Cart\./, '')} ${String(change?.before)} → ${String(change?.after)}`;
const silence = CHECKOUT_ONLY.timedOut ? 'timed out: nothing written' : 'written';
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="sl-lanes" viewBox="0 0 640 262" role="img" :aria-label="data.alt">
      <text class="sl-lane-name" x="0" :y="CART_Y + 4">zustand/Cart</text>
      <text class="sl-lane-name" x="0" :y="CHECKOUT_Y + 4">zustand/Checkout</text>
      <line class="sl-axis" :x1="LANE_X" x2="632" :y1="CART_Y" :y2="CART_Y" />
      <line class="sl-axis" :x1="LANE_X" x2="632" :y1="CHECKOUT_Y" :y2="CHECKOUT_Y" />
      <text class="sl-earlier" :x="LANE_X" :y="CART_Y + 20">earlier: add, add, gift wrap</text>
      <line class="sl-click-line" :x1="CLICK_X" :x2="CLICK_X" y1="24" y2="164" />
      <text class="sl-click-label" :x="CLICK_X" y="16" text-anchor="middle">the shopper sets helmets to 2</text>

      <g class="sl-event" :class="{ 'is-lit': step >= 0 }">
        <circle :cx="CLICK_X" :cy="CART_Y" r="9" />
        <text class="sl-action" :x="CLICK_X + 18" :y="CART_Y - 6">{{ CLICK.action?.type }}</text>
        <text class="sl-change" :x="CLICK_X + 18" :y="CART_Y + 12">{{ changeText }}</text>
      </g>

      <g class="sl-nothing" :class="{ 'is-lit': step >= 1 }">
        <line :x1="CLICK_X" x2="620" :y1="CHECKOUT_Y" :y2="CHECKOUT_Y" />
        <circle :cx="CLICK_X" :cy="CHECKOUT_Y" r="7" />
        <text :x="CLICK_X + 18" :y="CHECKOUT_Y - 10">{{ silence }}</text>
      </g>

      <g class="sl-numbers" :class="{ 'is-lit': step >= 2 }">
        <rect x="150" y="196" width="190" height="50" rx="10" class="sl-panel" />
        <text class="sl-number-label" x="166" y="215">THE PANEL SHOWS</text>
        <text class="sl-number" x="166" y="237">{{ FACTS.panel }}</text>
        <rect x="380" y="196" width="190" height="50" rx="10" class="sl-hand" />
        <text class="sl-number-label" x="396" y="215">BY HAND</text>
        <text class="sl-number" x="396" y="237">{{ FACTS.byHand }}</text>
        <text class="sl-gap" x="360" y="226" text-anchor="middle">≠</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .sl-lane-name {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.sl-axis {
  stroke: var(--rs-border-strong);
  stroke-width: 1.2;
}

.rv-stage svg .sl-earlier {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.sl-click-line {
  stroke: var(--rs-text-faint);
  stroke-width: 1;
  stroke-dasharray: 2 4;
}

.rv-stage svg .sl-click-label {
  font-size: 10.5px;
  letter-spacing: 0.04em;
  fill: var(--rs-text-muted);
}

.sl-event circle {
  fill: var(--rs-orange);
}

.rv-stage svg .sl-action {
  font-size: 12.5px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .sl-change {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.sl-nothing,
.sl-numbers {
  opacity: 0.15;
  transition: opacity 0.45s ease;
}

.sl-nothing.is-lit,
.sl-numbers.is-lit {
  opacity: 1;
}

.sl-nothing line {
  stroke: var(--rs-orange);
  stroke-width: 1.6;
  stroke-dasharray: 5 6;
}

.sl-nothing circle {
  fill: var(--rs-paper);
  stroke: var(--rs-orange);
  stroke-width: 1.6;
  stroke-dasharray: 3 3;
}

.rv-stage svg .sl-nothing text {
  font-size: 12px;
  fill: var(--rs-orange);
}

.sl-panel,
.sl-hand {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.sl-panel {
  stroke: var(--rs-orange);
}

.rv-stage svg .sl-number-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  fill: var(--rs-text-faint);
}

.rv-stage svg .sl-number {
  font-family: var(--rs-font-display);
  font-size: 17px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .sl-gap {
  font-size: 20px;
  fill: var(--rs-orange);
}
</style>
