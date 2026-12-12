<script setup lang="ts">
/**
 * The guard's two inputs: the payment event's payload and the context the machine held, side by
 * side, and under them the guard from the machine's file with each value under its term. The
 * values are the capture's; the adapter does not report the guard's result, and nor does this.
 * A step only lights what is already in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { MACHINE, PAYMENT } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const EVENT = { x: 0, y: 8, width: 290, height: 92 };
const CONTEXT = { x: 350, y: 8, width: 290, height: 92 };
const LEFT_TERM = 190;
const RIGHT_TERM = 450;
const GUARD_Y = 176;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="xs-guard" viewBox="0 0 640 236" role="img" :aria-label="data.alt">
      <g class="xs-card" :class="{ 'is-lit': step === 0 || step === 2 }">
        <rect :x="EVENT.x" :y="EVENT.y" :width="EVENT.width" :height="EVENT.height" rx="10" />
        <text :x="EVENT.x + 14" :y="EVENT.y + 22" class="xs-label">the event</text>
        <text :x="EVENT.x + 14" :y="EVENT.y + 44" class="xs-line">type: {{ PAYMENT.action?.type }}</text>
        <text :x="EVENT.x + 14" :y="EVENT.y + 76" class="xs-value">amountPaid: {{ PAYMENT.action?.amountPaid }}</text>
      </g>
      <g class="xs-card" :class="{ 'is-lit': step >= 1 }">
        <rect :x="CONTEXT.x" :y="CONTEXT.y" :width="CONTEXT.width" :height="CONTEXT.height" rx="10" />
        <text :x="CONTEXT.x + 14" :y="CONTEXT.y + 22" class="xs-label">the context, in {{ MACHINE.value }}</text>
        <text :x="CONTEXT.x + 14" :y="CONTEXT.y + 44" class="xs-line">items: {{ JSON.stringify(MACHINE.context.items) }}</text>
        <text :x="CONTEXT.x + 14" :y="CONTEXT.y + 76" class="xs-value">total: {{ MACHINE.context.total }}</text>
      </g>

      <VisualWire :d="`M${EVENT.x + 120} ${EVENT.y + EVENT.height} C${EVENT.x + 120} 140 ${LEFT_TERM} 130 ${LEFT_TERM} ${GUARD_Y - 34}`" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire :d="`M${CONTEXT.x + 130} ${CONTEXT.y + CONTEXT.height} C${CONTEXT.x + 130} 140 ${RIGHT_TERM} 130 ${RIGHT_TERM} ${GUARD_Y - 34}`" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />

      <g class="xs-rule" :class="{ 'is-lit': step === 2 }">
        <rect x="40" :y="GUARD_Y - 32" width="560" height="78" rx="10" />
        <text x="56" :y="GUARD_Y - 12" class="xs-label">the guard, paidInFull</text>
        <text :x="LEFT_TERM" :y="GUARD_Y + 12" text-anchor="middle" class="xs-term">event.amountPaid</text>
        <text x="320" :y="GUARD_Y + 12" text-anchor="middle" class="xs-term">===</text>
        <text :x="RIGHT_TERM" :y="GUARD_Y + 12" text-anchor="middle" class="xs-term">context.total</text>
        <text :x="LEFT_TERM" :y="GUARD_Y + 34" text-anchor="middle" class="xs-seen">{{ PAYMENT.action?.amountPaid }}</text>
        <text :x="RIGHT_TERM" :y="GUARD_Y + 34" text-anchor="middle" class="xs-seen">{{ MACHINE.context.total }}</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.xs-card rect,
.xs-rule rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition: stroke 0.3s ease;
}

.xs-card.is-lit rect,
.xs-rule.is-lit rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .xs-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .xs-line {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .xs-value {
  font-family: var(--rs-font-display);
  font-size: 19px;
  font-weight: 600;
}

.rv-stage svg .xs-term {
  font-size: 13px;
}

.rv-stage svg .xs-seen {
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-orange-deep);
  opacity: 0;
  transition: opacity 0.4s ease;
}

.rv-stage svg .xs-rule.is-lit .xs-seen {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .xs-card rect,
  .xs-rule rect,
  .xs-seen {
    transition: none;
  }
}
</style>
