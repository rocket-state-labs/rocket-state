<script setup lang="ts">
/**
 * "A copy that nothing reveals": the cart grown without the habits. Two pages write the cart; a
 * pod nobody labelled sits beside it. The cart page's move reports a removal and an addition; the
 * heart's copy reports an addition only, with no origin; the unlabelled pod reports nothing at all.
 * Everything is in place from the first frame: a step lights what it is about.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode, { type NodeState } from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { SPRAWL_STATE, SPRAWL_WAITS, type CartEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const [, MOVED, COPIED] = SPRAWL_WAITS;
const WRITERS = [
  { name: 'cart page', detail: 'moves the item', y: 14 },
  { name: 'product page heart', detail: 'copies the item', y: 106 },
];
const CART = { x: 236, y: 14, width: 190, height: 140 };
const GHOST = { x: 236, y: 188, width: 190, height: 46 };
const STREAM_X = 452;

function writerState(step: number, index: number): NodeState {
  if (step === index) return 'lit';
  return step === 2 ? 'dim' : 'idle';
}

function changeWords(event: CartEvent): string[] {
  return (event.changes ?? []).map((change) => {
    const field = change.path.replace(/^Cart\./, '');
    if ('after' in change) return `+ ${field} ${JSON.stringify(change.after)}`;
    return `- ${field} ${JSON.stringify(change.before)}`;
  });
}

/** The event rows on the right: the move's two, then the copy's one, each with the step it lights in. */
const STREAM = [
  ...(MOVED ?? []).map((event) => ({ event, step: 0 })),
  ...(COPIED ?? []).map((event) => ({ event, step: 1 })),
];
const copied = (COPIED?.[0]?.changes?.[0]?.after ?? '') as string;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="sp-sprawl" viewBox="0 0 640 250" role="img" :aria-label="data.alt">
      <VisualWire v-for="(writer, index) in WRITERS" :key="`wire-${writer.name}`" :d="`M170 ${writer.y + 23} C204 ${writer.y + 23} 204 ${CART.y + 70} ${CART.x} ${CART.y + 70}`" :state="step === index ? 'lit' : 'idle'" :pulse="step === index" :beat="step" />
      <VisualNode v-for="(writer, index) in WRITERS" :key="writer.name" :x="0" :y="writer.y" :width="170" :height="46" :label="writer.detail" :value="writer.name" :state="writerState(step, index)" :beat="step" />

      <g class="sp-cart">
        <rect :x="CART.x" :y="CART.y" :width="CART.width" :height="CART.height" rx="12" />
        <text class="sp-title" :x="CART.x + 14" :y="CART.y + 24">Cart</text>
        <text class="sp-key" :x="CART.x + 14" :y="CART.y + 52">lines</text>
        <text class="sp-key" :x="CART.x + 14" :y="CART.y + 100">savedForLater</text>
        <text v-for="(item, index) in SPRAWL_STATE.lines" :key="`line-${item}`" class="sp-item" :class="{ 'is-copy': item === copied && step >= 1 }" :x="CART.x + 14 + index * 84" :y="CART.y + 72">{{ item }}</text>
        <text v-for="(item, index) in SPRAWL_STATE.savedForLater" :key="`saved-${item}`" class="sp-item" :class="{ 'is-copy': item === copied && step >= 1, 'is-later': item === copied && step < 1 }" :x="CART.x + 14 + index * 84" :y="CART.y + 120">{{ item }}</text>
      </g>

      <g class="sp-ghost" :class="{ 'is-lit': step === 2 }">
        <rect :x="GHOST.x" :y="GHOST.y" :width="GHOST.width" :height="GHOST.height" rx="10" />
        <text class="sp-key" :x="GHOST.x + 14" :y="GHOST.y + 19">NO LABEL</text>
        <text class="sp-title" :x="GHOST.x + 14" :y="GHOST.y + 36">recentlyViewed</text>
      </g>
      <text class="sp-nothing" :class="{ 'is-lit': step === 2 }" :x="STREAM_X" :y="GHOST.y + 28">written, no event</text>

      <text class="sp-key" :x="STREAM_X" y="12">EVENTS</text>
      <g v-for="(row, index) in STREAM" :key="index" class="sp-event" :class="{ 'is-shown': step >= row.step, 'is-lit': step === row.step, 'is-copy': row.step === 1 }">
        <text class="sp-type" :x="STREAM_X" :y="34 + index * 46">{{ row.event.type }}{{ row.event.origin === undefined ? '  · no origin' : '' }}</text>
        <text v-for="(line, place) in changeWords(row.event)" :key="place" class="sp-change" :x="STREAM_X" :y="50 + index * 46 + place * 14">{{ line }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.sp-cart rect,
.sp-ghost rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.sp-ghost rect {
  stroke-dasharray: 4 4;
}

.sp-ghost {
  opacity: 0.55;
  transition: opacity 0.4s ease;
}

.sp-ghost.is-lit {
  opacity: 1;
}

.sp-ghost.is-lit rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .sp-title {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .sp-key {
  font-size: 9.5px;
  letter-spacing: 0.08em;
  fill: var(--rs-text-faint);
}

.rv-stage svg .sp-item {
  font-size: 12px;
  fill: var(--rs-text);
  transition:
    fill 0.4s ease,
    opacity 0.4s ease;
}

.rv-stage svg .sp-item.is-later {
  opacity: 0.2;
}

.rv-stage svg .sp-item.is-copy {
  fill: var(--rs-orange);
  font-weight: 700;
}

.sp-event {
  opacity: 0.18;
  transition: opacity 0.45s ease;
}

.sp-event.is-shown {
  opacity: 1;
}

.rv-stage svg .sp-type {
  font-size: 11.5px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .sp-event.is-copy .sp-type {
  fill: var(--rs-orange);
}

.rv-stage svg .sp-change {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .sp-nothing {
  font-size: 11px;
  fill: var(--rs-text-faint);
  opacity: 0.3;
  transition: opacity 0.4s ease;
}

.rv-stage svg .sp-nothing.is-lit {
  fill: var(--rs-orange);
  opacity: 1;
}
</style>
