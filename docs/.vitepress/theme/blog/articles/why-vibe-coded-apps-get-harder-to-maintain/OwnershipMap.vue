<script setup lang="ts">
/**
 * "Who owns each piece of state", before and after the repair: the two owners at the left, and at
 * the right the three sums the checkout shows. Before, they are copies stored in the Checkout store
 * and kept in step by a listener; after, one function works them out from the owners each time
 * they are read. Both pictures are drawn from the first frame, one at a time, so nothing moves.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CHECKOUT_BEFORE } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const WIDTH = 176;
const HEIGHT = 48;
const OWNERS = [
  { path: 'Cart.items', y: 52 },
  { path: 'Checkout.giftWrap', y: 168 },
];
const SUMS = ['subtotal', 'shipping', 'total'].map((name, index) => ({ name, y: 22 + index * 88, stored: CHECKOUT_BEFORE[name] }));
const FUNCTION = { x: 232, y: 110 };
const SUM_X = 464;

function curve(fromX: number, fromY: number, toX: number, toY: number): string {
  const middleX = (fromX + toX) / 2;
  return `M${fromX} ${fromY} C${middleX} ${fromY} ${middleX} ${toY} ${toX} ${toY}`;
}

const middleOf = (y: number) => y + HEIGHT / 2;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="om-map" viewBox="0 0 640 262" role="img" :aria-label="data.alt">
      <g class="om-version om-copies" :class="{ 'is-shown': step === 0 }">
        <VisualWire v-for="sum in SUMS" :key="`copy-${sum.name}`" :d="curve(WIDTH, middleOf(OWNERS[0].y), SUM_X, middleOf(sum.y))" state="idle" />
        <text class="om-wire-label" x="320" y="14" text-anchor="middle">a listener, only when the item count changes</text>
        <VisualNode v-for="sum in SUMS" :key="`stored-${sum.name}`" :x="SUM_X" :y="sum.y" :width="WIDTH" :height="HEIGHT" :label="`stored copy = ${String(sum.stored)}`" :value="`Checkout.${sum.name}`" state="stale" />
      </g>
      <g class="om-version" :class="{ 'is-shown': step > 0 }">
        <VisualWire v-for="owner in OWNERS" :key="`in-${owner.path}`" :d="curve(WIDTH, middleOf(owner.y), FUNCTION.x, middleOf(FUNCTION.y))" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
        <VisualWire v-for="sum in SUMS" :key="`out-${sum.name}`" :d="curve(FUNCTION.x + WIDTH, middleOf(FUNCTION.y), SUM_X, middleOf(sum.y))" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" :delay="300" />
        <VisualNode :x="FUNCTION.x" :y="FUNCTION.y" :width="WIDTH" :height="HEIGHT" label="a pure function" value="orderSummary()" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />
        <VisualNode v-for="sum in SUMS" :key="`computed-${sum.name}`" :x="SUM_X" :y="sum.y" :width="WIDTH" :height="HEIGHT" label="worked out when read" :value="sum.name" state="idle" />
      </g>
      <VisualNode v-for="owner in OWNERS" :key="owner.path" :x="0" :y="owner.y" :width="WIDTH" :height="HEIGHT" label="owner" :value="owner.path" :state="step === 2 ? 'flash' : 'lit'" :beat="step" />
    </svg>
  </StepFrame>
</template>

<style scoped>
.om-version {
  opacity: 0;
  transition: opacity 0.5s ease;
}

.om-version.is-shown {
  opacity: 1;
}

.om-copies :deep(.rv-wire-line) {
  stroke-dasharray: 4 5;
}

.rv-stage svg .om-wire-label {
  font-size: 11px;
  fill: var(--rs-text-muted);
}
</style>
