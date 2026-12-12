<script setup lang="ts">
/**
 * The same click, two views: at the left the cart's page as the screen shows it, at the right the
 * event the click left in the state. The screen changes in one place and looks right; only the
 * event says that the click reached the state, and who made the write. Every word is the
 * capture's: the screen's two lines and the `pod/Cart` event.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import { changeLine, halvesOf } from './story.ts';
import type { TwoViewsData } from './visuals.ts';

const props = defineProps<{ data: TwoViewsData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const before = computed(() => halvesOf(props.data.before));
const after = computed(() => halvesOf(props.data.after));
const [kind, name] = props.data.event.type.split('/');
const change = changeLine(props.data.event.changes?.[0] ?? { path: '' });
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 214" role="img" :aria-label="data.alt" class="why-views">
      <text class="rv-quiet" x="0" y="12">What the screen shows</text>
      <text class="rv-quiet" x="344" y="12">What the state reports</text>
      <line class="rv-rule" x1="322" y1="2" x2="322" y2="210" />

      <!-- The page -->
      <rect class="why-window" x="0" y="26" width="300" height="180" rx="10" />
      <path class="why-window-bar" d="M10 26h280a10 10 0 0 1 10 10v18h-300v-18a10 10 0 0 1 10-10z" />
      <circle v-for="dot in 3" :key="dot" class="why-dot" :cx="4 + dot * 12" cy="40" r="3.4" />
      <text class="why-address" x="54" y="44">localhost/shop</text>

      <text class="why-line" x="18" y="98">
        <tspan>Total </tspan>
        <tspan class="why-total" :class="{ 'is-changed': step === 2 }">{{ step >= 2 ? after.total.replace('Total ', '') : before.total.replace('Total ', '') }}</tspan>
        <tspan>, shipping </tspan>
        <tspan class="why-fee">{{ after.shipping.replace('shipping ', '') }}</tspan>
      </text>
      <text class="rv-note why-fee-note rv-fade" :class="{ 'is-hidden': step !== 2 }" x="18" y="122">the fee did not move</text>

      <g class="why-button">
        <rect x="18" y="146" width="122" height="34" rx="8" />
        <text x="79" y="167" text-anchor="middle">Add fuel cell</text>
      </g>
      <g class="why-button" :class="{ 'is-pressed': step === 1 }">
        <rect x="152" y="146" width="122" height="34" rx="8" />
        <text x="213" y="167" text-anchor="middle">Add antenna</text>
      </g>
      <circle class="why-ripple rv-fade" :class="{ 'is-hidden': step !== 1 }" cx="213" cy="163" r="26" />

      <!-- The event -->
      <g class="rv-fade" :class="{ 'is-hidden': step < 3 }">
        <rect class="why-card" :class="{ 'is-lit': step === 3 }" x="344" y="26" width="296" height="180" rx="10" />
        <text class="why-card-kind" x="362" y="52">{{ kind }}</text>
        <text class="why-card-name" x="362" y="76">{{ name }}</text>
        <g class="why-field" :class="{ 'is-lit': step >= 3 }">
          <rect x="362" y="96" width="260" height="30" rx="7" />
          <text x="374" y="115"><tspan class="why-key">origin</tspan> {{ data.event.origin }}</text>
        </g>
        <g class="why-field" :class="{ 'is-lit': step >= 3 }">
          <rect x="362" y="136" width="260" height="30" rx="7" />
          <text x="374" y="155">{{ change }}</text>
        </g>
        <text class="rv-quiet" x="362" y="190">changes, before and after</text>
      </g>
      <g class="rv-fade" :class="{ 'is-hidden': step >= 3 }">
        <rect class="why-empty" x="344" y="26" width="296" height="180" rx="10" />
        <text class="rv-quiet" x="492" y="121" text-anchor="middle">nothing read yet</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.why-window,
.why-card {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.why-window-bar {
  fill: var(--rs-paper-tint);
}

.why-dot {
  fill: var(--rs-border-strong);
}

.rv-stage svg .why-address {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .why-line {
  font-family: var(--rs-font-display);
  font-size: 19px;
  font-weight: 600;
}

.rv-stage svg .why-total {
  transition: fill 0.4s ease;
}

.rv-stage svg .why-total.is-changed {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .why-fee-note {
  fill: var(--rs-text-faint);
}

.why-button rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.3s ease,
    fill 0.3s ease;
}

.rv-stage svg .why-button text {
  font-family: var(--rs-font-body);
  font-size: 12.5px;
}

.why-button.is-pressed rect {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
}

.why-ripple {
  fill: none;
  stroke: var(--rs-orange);
  stroke-opacity: 0.45;
  stroke-width: 6;
}

.why-card.is-lit {
  stroke: var(--rs-orange);
}

.why-empty {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 5;
}

.rv-stage svg .why-card-kind {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .why-card-name {
  font-family: var(--rs-font-display);
  font-size: 17px;
  font-weight: 600;
}

.why-field rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.why-field.is-lit rect {
  fill: var(--rs-orange-soft);
  stroke: rgba(246, 130, 31, 0.5);
}

.rv-stage svg .why-key {
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .why-window,
  .why-card,
  .why-button rect,
  .why-field rect,
  .rv-stage svg .why-total {
    transition: none;
  }
}
</style>
