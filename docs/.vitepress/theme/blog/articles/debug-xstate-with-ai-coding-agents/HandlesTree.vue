<script setup lang="ts">
/**
 * Refused, or not handled: two questions after a machine did not move. Is there an event? Is its
 * type in `handles`? The two payment events of the capture take their branches, one a step. The
 * tree is a reading; the events and `handles` are the capture's. A step only lights what is in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { MACHINE, MISSPELLED, PAYMENT } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const W = 176;
const H = 46;
const ROOT = { x: 0, y: 22 };
const ASKED = { x: 232, y: 22 };
const NEVER = { x: 464, y: 22 };
const HANDLED = { x: 232, y: 122 };
const GUARD = { x: 464, y: 122 };
const UNHANDLED = { x: 464, y: 212 };

const right = (from: { x: number; y: number }, to: { x: number; y: number }) =>
  `M${from.x + W} ${from.y + H / 2} C${(from.x + W + to.x) / 2} ${from.y + H / 2} ${(from.x + W + to.x) / 2} ${to.y + H / 2} ${to.x} ${to.y + H / 2}`;
const down = (from: { x: number; y: number }, to: { x: number; y: number }) => `M${from.x + W / 2} ${from.y + H} L${to.x + W / 2} ${to.y}`;

const isPayment = (step: number) => step === 1;
const isMisspelled = (step: number) => step === 2;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="xs-tree" viewBox="0 0 640 272" role="img" :aria-label="data.alt">
      <text class="rv-quiet" :x="ASKED.x + W + 12" :y="ASKED.y + 14">no</text>
      <text class="rv-quiet" :x="HANDLED.x + W / 2 + 8" :y="HANDLED.y - 30">yes</text>
      <text class="rv-quiet" :x="HANDLED.x + W + 12" :y="HANDLED.y + 14">yes</text>
      <text class="rv-quiet" :x="HANDLED.x + W + 12" :y="UNHANDLED.y + 14">no</text>

      <VisualWire :d="right(ROOT, ASKED)" :state="step === 0 ? 'lit' : 'idle'" :pulse="step === 0" :beat="step" />
      <VisualWire :d="right(ASKED, NEVER)" state="idle" />
      <VisualWire :d="down(ASKED, HANDLED)" :state="step > 0 ? 'lit' : 'idle'" :pulse="step > 0" :beat="step" />
      <VisualWire :d="right(HANDLED, GUARD)" :state="isPayment(step) ? 'lit' : 'idle'" :pulse="isPayment(step)" :beat="step" :delay="500" />
      <VisualWire :d="right(HANDLED, UNHANDLED)" :state="isMisspelled(step) ? 'lit' : 'idle'" :pulse="isMisspelled(step)" :beat="step" :delay="500" />

      <VisualNode :x="ROOT.x" :y="ROOT.y" :width="W" label="observed" :value="`still ${MACHINE.value}`" :state="step === 0 ? 'lit' : 'idle'" />
      <VisualNode :x="ASKED.x" :y="ASKED.y" :width="W" label="question" value="an event?" :state="step > 0 ? 'lit' : 'idle'" />
      <VisualNode :x="NEVER.x" :y="NEVER.y" :width="W" label="it never reached" value="the actor" :state="step > 0 ? 'dim' : 'idle'" />
      <VisualNode :x="HANDLED.x" :y="HANDLED.y" :width="W" label="question" value="type in handles?" :state="step > 0 ? 'lit' : 'idle'" />
      <VisualNode :x="GUARD.x" :y="GUARD.y" :width="W" label="most often" value="a guard refused" :state="isPayment(step) ? 'flash' : isMisspelled(step) ? 'dim' : 'idle'" :beat="step" />
      <VisualNode :x="UNHANDLED.x" :y="UNHANDLED.y" :width="W" label="no state" value="handles the type" :state="isMisspelled(step) ? 'flash' : isPayment(step) ? 'dim' : 'idle'" :beat="step" />

      <!-- What the machine listed, and the two events -->
      <text x="0" y="112" class="xs-head">handles</text>
      <text v-for="(type, index) in MACHINE.handles" :key="type" x="0" :y="130 + index * 16" class="xs-handle" :class="{ 'is-lit': isPayment(step) && type === PAYMENT.action?.type }">{{ type }}</text>
      <g class="xs-event" :class="{ 'is-lit': isPayment(step) }">
        <rect x="0" y="182" width="190" height="24" rx="12" />
        <text x="95" y="198" text-anchor="middle">{{ PAYMENT.action?.type }}</text>
      </g>
      <g class="xs-event" :class="{ 'is-lit': isMisspelled(step) }">
        <rect x="0" y="216" width="190" height="24" rx="12" />
        <text x="95" y="232" text-anchor="middle">{{ MISSPELLED.action?.type }}</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .xs-head {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .xs-handle {
  font-size: 11px;
  fill: var(--rs-text-muted);
  transition: fill 0.3s ease;
}

.rv-stage svg .xs-handle.is-lit {
  fill: var(--rs-orange-deep);
}

.xs-event {
  opacity: 0.4;
  transition: opacity 0.4s ease;
}

.xs-event.is-lit {
  opacity: 1;
}

.xs-event rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.xs-event.is-lit rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .xs-event text {
  font-size: 10.5px;
}

@media (prefers-reduced-motion: reduce) {
  .xs-handle,
  .xs-event {
    transition: none;
  }
}
</style>
