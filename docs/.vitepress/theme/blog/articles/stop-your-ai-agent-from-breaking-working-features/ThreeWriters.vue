<script setup lang="ts">
/**
 * "Three writers, one total": the functions of the cart that write `Cart.total`, before and after
 * the coupon change. Each writer keeps its place from the first frame; a step lights a writer, dims
 * one, or shows the calculation it uses now (both are drawn, one at a time, so nothing moves).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode, { type NodeState } from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const WRITER = { x: 0, width: 250, height: 52 };
const TOTAL = { x: 450, y: 86, width: 190, height: 52 };

/** Each writer: its name, what it does to the total before and after the change, and its look per step. */
const WRITERS: Array<{ name: string; y: number; before: string; after: string; states: NodeState[] }> = [
  { name: 'add', y: 10, before: 'total + price', after: 'totalFor(items, coupon)', states: ['lit', 'lit', 'idle'] },
  { name: 'applyCoupon', y: 86, before: '', after: 'totalFor(items, code)', states: ['dim', 'flash', 'idle'] },
  { name: 'remove', y: 162, before: 'total - price', after: 'total - price', states: ['lit', 'idle', 'stale'] },
];

function wireOf(y: number): string {
  const startX = WRITER.x + WRITER.width;
  const startY = y + WRITER.height / 2;
  const endY = TOTAL.y + TOTAL.height / 2;
  const middleX = (startX + TOTAL.x) / 2;
  return `M${startX} ${startY} C${middleX} ${startY} ${middleX} ${endY} ${TOTAL.x} ${endY}`;
}

function wireState(state: NodeState): 'idle' | 'lit' | 'dim' {
  if (state === 'dim') return 'dim';
  return state === 'idle' ? 'idle' : 'lit';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="tw-writers" viewBox="0 0 640 236" role="img" :aria-label="data.alt">
      <VisualWire v-for="writer in WRITERS" :key="`wire-${writer.name}`" :d="wireOf(writer.y)" :state="wireState(writer.states[step])" :pulse="writer.states[step] === 'lit' || writer.states[step] === 'flash'" :beat="step" />
      <VisualNode :x="TOTAL.x" :y="TOTAL.y" :width="TOTAL.width" :height="TOTAL.height" label="stored" value="Cart.total" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />
      <g v-for="writer in WRITERS" :key="writer.name">
        <g class="tw-version" :class="{ 'is-shown': step === 0 }">
          <VisualNode :x="WRITER.x" :y="writer.y" :width="WRITER.width" :height="WRITER.height" :label="writer.name" :value="writer.before || 'not written yet'" :state="writer.states[step]" :beat="step" />
        </g>
        <g class="tw-version" :class="{ 'is-shown': step > 0 }">
          <VisualNode :x="WRITER.x" :y="writer.y" :width="WRITER.width" :height="WRITER.height" :label="writer.name" :value="writer.after" :state="writer.states[step]" :beat="step" />
        </g>
      </g>
      <text class="tw-note" :class="{ 'is-shown': step === 2 }" :x="WRITER.x + WRITER.width / 2" y="232" text-anchor="middle">still assumes there is no coupon</text>
    </svg>
  </StepFrame>
</template>

<style scoped>
.tw-version,
.tw-note {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.tw-version.is-shown,
.tw-note.is-shown {
  opacity: 1;
}

.rv-stage svg .tw-note {
  font-size: 11.5px;
  fill: var(--rs-orange);
}
</style>
