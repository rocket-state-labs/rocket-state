<script setup lang="ts">
/**
 * Where the line an agent may read can be drawn, three ways: a store with no label is never
 * sent; a value under a key on the default list stays in the app, and one under another name is
 * sent; and a whole domain left out with `except` is not sent at all, its name included.
 * Conceptual: the rules are the documentation's (`docs/agent/redaction.md`), and no data is shown.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const ROWS = { internal: 34, account: 116, payment: 214 };
const STORE = { x: 0, width: 132, height: 52 };
const GATE_X = 300;
const AGENT = { x: 520, y: 26, width: 120, height: 248 };
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 290" role="img" :aria-label="data.alt" class="architecture-privacy">
      <text class="rv-quiet" x="0" y="14">your app</text>
      <text class="rv-quiet" :x="AGENT.x" y="14">the agent reads</text>
      <rect class="pl-agent" :x="AGENT.x" :y="AGENT.y" :width="AGENT.width" :height="AGENT.height" rx="10" />

      <!-- No label: never sent -->
      <g class="pl-row" :class="{ 'is-on': step === 0 }">
        <rect class="pl-store" :x="STORE.x" :y="ROWS.internal" :width="STORE.width" :height="STORE.height" rx="9" />
        <text class="pl-name" x="14" :y="ROWS.internal + 22">Internal</text>
        <text class="pl-detail" x="14" :y="ROWS.internal + 40">no label</text>
        <line class="pl-stop" :x1="STORE.width + 14" :x2="STORE.width + 14" :y1="ROWS.internal + 8" :y2="ROWS.internal + 44" />
        <text class="pl-note" :x="STORE.width + 26" :y="ROWS.internal + 30">never sent</text>
      </g>

      <!-- A key-name list: a listed key stays, another name passes -->
      <g class="pl-row" :class="{ 'is-on': step === 1 || step === 2 }">
        <rect class="pl-store" :x="STORE.x" :y="ROWS.account" :width="STORE.width" height="74" rx="9" />
        <text class="pl-name" x="14" :y="ROWS.account + 22">Account</text>
        <text class="pl-detail" x="14" :y="ROWS.account + 42">accessToken</text>
        <text class="pl-detail" x="14" :y="ROWS.account + 60">another key name</text>
        <VisualWire :d="`M${STORE.width} ${ROWS.account + 38} L${AGENT.x} ${ROWS.account + 38}`" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
        <VisualWire :d="`M${STORE.width} ${ROWS.account + 56} L${AGENT.x} ${ROWS.account + 56}`" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
        <rect class="pl-gate" :x="GATE_X - 4" :y="ROWS.account + 4" width="8" height="66" rx="3" />
        <text class="pl-gate-text" :x="GATE_X" :y="ROWS.account - 6" text-anchor="middle">a list of key names</text>
        <g class="pl-card" :class="{ 'is-shown': step >= 1 }">
          <rect :x="AGENT.x + 8" :y="ROWS.account + 28" width="104" height="20" rx="5" />
          <text :x="AGENT.x + 16" :y="ROWS.account + 42">Redacted</text>
        </g>
        <g class="pl-card is-leak" :class="{ 'is-shown': step >= 2 }">
          <rect :x="AGENT.x + 8" :y="ROWS.account + 52" width="104" height="20" rx="5" />
          <text :x="AGENT.x + 16" :y="ROWS.account + 66">sent as is</text>
        </g>
      </g>

      <!-- A whole domain left out -->
      <g class="pl-row" :class="{ 'is-on': step === 3 }">
        <rect class="pl-store" :x="STORE.x" :y="ROWS.payment" :width="STORE.width" :height="STORE.height" rx="9" />
        <text class="pl-name" x="14" :y="ROWS.payment + 22">Payment</text>
        <text class="pl-detail" x="14" :y="ROWS.payment + 40">labelled</text>
        <rect class="pl-domain" :class="{ 'is-shut': step >= 3 }" :x="STORE.width + 10" :y="ROWS.payment + 6" :width="AGENT.x - STORE.width - 20" height="40" rx="8" />
        <text class="pl-gate-text" :x="(STORE.width + AGENT.x) / 2" :y="ROWS.payment + 30" text-anchor="middle">except: ['Payment']</text>
        <text class="pl-note" :class="{ 'is-shown': step >= 3 }" :x="AGENT.x + 12" :y="ROWS.payment + 30">not even its name</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.pl-agent {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.pl-row {
  opacity: 0.45;
  transition: opacity 0.4s ease;
}

.pl-row.is-on {
  opacity: 1;
}

.pl-store {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.rv-stage svg .pl-name {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .pl-detail {
  font-size: 10px;
  fill: var(--rs-text-muted);
}

.pl-stop {
  stroke: var(--rs-text);
  stroke-width: 3;
  stroke-linecap: round;
}

.rv-stage svg .pl-note {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.pl-gate {
  fill: var(--rs-text-muted);
}

.rv-stage svg .pl-gate-text {
  font-size: 10px;
  fill: var(--rs-text-muted);
}

.pl-card {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.pl-card.is-shown {
  opacity: 1;
}

.pl-card rect {
  fill: var(--rs-paper);
  stroke: var(--rs-text-muted);
}

.rv-stage svg .pl-card text {
  font-size: 10px;
  fill: var(--rs-text);
}

.pl-card.is-leak rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .pl-card.is-leak text {
  fill: var(--rs-orange-deep);
}

.pl-domain {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 3;
  transition: fill 0.4s ease;
}

.pl-domain.is-shut {
  fill: var(--rs-flash-soft);
  stroke: var(--rs-text);
  stroke-dasharray: none;
}

.rv-stage svg .pl-domain.is-shut + .pl-gate-text {
  fill: var(--rs-text);
}

@media (prefers-reduced-motion: reduce) {
  .pl-row,
  .pl-card,
  .pl-domain {
    transition: none;
  }
}
</style>
