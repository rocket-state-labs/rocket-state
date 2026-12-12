<script setup lang="ts">
/**
 * One click, the four events it reported, in the order they arrived: the pod's write with the
 * origin it was given, the computed pod and the satellite each with what woke it, then the Valtio
 * store's one event with the paths that changed, reported after the turn of writes ended. Every
 * label, time and change is the capture's (`wait_for_event`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CART, changeLine, labelOf, SAVED, SAVED_BADGE, SAVED_TOTAL, type ReportedEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const kindOf = (event: ReportedEvent) => event.type.slice(0, event.type.indexOf('/'));
const changesOf = (event: ReportedEvent) => (event.changes ?? []).map((change) => changeLine(change, labelOf(event)));

const PODS = [SAVED, SAVED_TOTAL, SAVED_BADGE];
const TILE = { width: 150, height: 52 };
const podX = (index: number) => 108 + index * 178;
const POD_Y = 46;
const CART_Y = 196;

/** From which step each piece is drawn lit. */
const LIT_FROM = { saved: 0, reactions: 1, cart: 2 };
const stateAt = (step: number, from: number) => (step === from ? 'flash' : step > from ? 'lit' : 'idle');
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 300" role="img" :aria-label="data.alt" class="understand-chain">
      <!-- The click -->
      <g class="cc-click" :class="{ 'is-on': step >= 0 }">
        <circle cx="34" :cy="POD_Y + TILE.height / 2" r="22" />
        <text x="34" :y="POD_Y + TILE.height / 2 + 4" text-anchor="middle">click</text>
      </g>
      <text class="rv-quiet" x="0" y="20">pods: reported as each write happens</text>
      <text class="rv-quiet" x="0" :y="CART_Y - 26">valtio: reported once, after the turn of writes</text>

      <VisualWire :d="`M56 ${POD_Y + TILE.height / 2} L${podX(0)} ${POD_Y + TILE.height / 2}`" state="lit" :pulse="step === 0" :beat="step" />
      <VisualWire
        v-for="index in 2"
        :key="`trigger-${index}`"
        :d="`M${podX(index - 1) + TILE.width} ${POD_Y + TILE.height / 2} L${podX(index)} ${POD_Y + TILE.height / 2}`"
        :state="step >= LIT_FROM.reactions ? 'lit' : 'idle'"
        :pulse="step === LIT_FROM.reactions"
        :beat="step"
        :delay="(index - 1) * 380"
      />
      <text
        v-for="index in 2"
        :key="`why-${index}`"
        class="cc-why"
        :class="{ 'is-on': step >= LIT_FROM.reactions }"
        :x="podX(index) - 14"
        :y="POD_Y + TILE.height + 22"
        text-anchor="middle"
      >
        {{ `triggeredBy ${PODS[index].triggeredBy?.join(', ') ?? ''}` }}
      </text>
      <VisualNode
        v-for="(event, index) in PODS"
        :key="event.type"
        :x="podX(index)"
        :y="POD_Y"
        :width="TILE.width"
        :height="TILE.height"
        :label="`${kindOf(event)} · ${event.msSinceSessionStart} ms`"
        :value="labelOf(event)"
        :state="stateAt(step, index === 0 ? LIT_FROM.saved : LIT_FROM.reactions)"
        :beat="step"
      />
      <text class="cc-origin" :class="{ 'is-on': step >= LIT_FROM.saved }" :x="podX(0) + TILE.width / 2" :y="POD_Y - 10" text-anchor="middle">
        {{ `origin ${SAVED.origin}` }}
      </text>
      <text v-for="(line, index) in changesOf(SAVED)" :key="`saved-${index}`" class="cc-change" :x="podX(0) + 8" :y="POD_Y + TILE.height + 40 + index * 14">{{ line }}</text>
      <text v-for="(line, index) in changesOf(SAVED_TOTAL)" :key="`total-${index}`" class="cc-change is-later" :class="{ 'is-on': step >= LIT_FROM.reactions }" :x="podX(1) + 8" :y="POD_Y + TILE.height + 40 + index * 14">{{ line }}</text>

      <!-- The Valtio store's one event -->
      <VisualWire
        :d="`M34 ${POD_Y + TILE.height / 2 + 22} C34 ${CART_Y + 40} 60 ${CART_Y + TILE.height / 2} ${podX(0)} ${CART_Y + TILE.height / 2}`"
        :state="step >= LIT_FROM.cart ? 'lit' : 'idle'"
        :pulse="step === LIT_FROM.cart"
        :beat="step"
      />
      <VisualNode
        :x="podX(0)"
        :y="CART_Y"
        :width="TILE.width"
        :height="TILE.height"
        :label="`${kindOf(CART)} · ${CART.msSinceSessionStart} ms`"
        :value="labelOf(CART)"
        :state="step === LIT_FROM.cart ? 'flash' : 'idle'"
        :beat="step"
      />
      <g class="cc-cart-changes" :class="{ 'is-on': step >= LIT_FROM.cart }">
        <text v-for="(line, index) in changesOf(CART)" :key="`cart-${index}`" class="cc-change is-cart" :x="podX(0) + TILE.width + 18" :y="CART_Y + 22 + index * 16">{{ line }}</text>
        <text class="cc-none" :x="podX(0) + TILE.width + 18" :y="CART_Y + 22 + changesOf(CART).length * 16 + 6">no action, no origin</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.cc-click circle {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.rv-stage svg .cc-click text {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

.rv-stage svg .cc-origin,
.rv-stage svg .cc-why {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
  transition: fill 0.3s ease;
}

.rv-stage svg .cc-origin.is-on,
.rv-stage svg .cc-why.is-on {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .cc-change {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
  transition: opacity 0.3s ease;
}

.rv-stage svg .cc-change.is-later:not(.is-on) {
  opacity: 0.25;
}

.cc-cart-changes {
  opacity: 0.2;
  transition: opacity 0.4s ease;
}

.cc-cart-changes.is-on {
  opacity: 1;
}

.rv-stage svg .cc-change.is-cart {
  font-size: 11px;
  fill: var(--rs-text);
}

.rv-stage svg .cc-none {
  font-size: 9.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .cc-cart-changes,
  .rv-stage svg .cc-origin,
  .rv-stage svg .cc-why {
    transition: none;
  }
}
</style>
