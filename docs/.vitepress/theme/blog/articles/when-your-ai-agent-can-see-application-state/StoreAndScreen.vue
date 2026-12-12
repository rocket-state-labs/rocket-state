<script setup lang="ts">
/**
 * One click, seen twice: what the state did (the captured event, at the left) and what the screen
 * showed (read from the page, at the right). The total followed the store and the badge did not,
 * and the last step ties the badge to the line that reads the cart once. Every value is the
 * capture's (`story.ts`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { ADDED, BUG_SCREENS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const change = ADDED.changes?.[0];
const item = (change?.after ?? {}) as { id?: string; price?: number; qty?: number };
const screen = BUG_SCREENS.after;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="see-two" viewBox="0 0 640 296" role="img" :aria-label="data.alt">
      <!-- The click, over both columns -->
      <g class="see-two-click" :class="{ 'is-now': step === 0 }">
        <rect x="218" y="8" width="204" height="30" rx="15" />
        <circle cx="240" cy="23" r="4.5" />
        <text x="254" y="27.5">click · Add to cart</text>
      </g>
      <path class="see-two-fork" d="M320 38 V52 M320 52 H160 V64 M320 52 H480 V64" />

      <!-- State, from the event -->
      <g class="see-two-panel" :class="{ 'is-filled': step >= 1, 'is-lit': step === 1 }">
        <rect class="see-two-box" x="12" y="64" width="296" height="150" rx="12" />
        <text class="see-two-head" x="30" y="88">State · from the event</text>
        <g class="see-two-fill">
          <text class="see-two-type" x="30" y="118">{{ ADDED.type }}</text>
          <text class="see-two-action" x="30" y="142">{{ ADDED.action?.type }}</text>
          <text class="see-two-change" x="30" y="172">+ {{ change?.path }}</text>
          <text class="see-two-value" x="46" y="194">{ {{ item.id }}, price {{ item.price }}, qty {{ item.qty }} }</text>
        </g>
      </g>

      <!-- Screen, read from the page -->
      <g class="see-two-panel" :class="{ 'is-filled': step >= 2, 'is-lit': step === 2 }">
        <rect class="see-two-box" x="332" y="64" width="296" height="150" rx="12" />
        <text class="see-two-head" x="350" y="88">Screen · read from the page</text>
        <g class="see-two-fill">
          <text class="see-two-label" x="350" y="128">badge</text>
          <g class="see-two-badge" :class="{ 'is-wrong': step >= 2 }">
            <circle cx="372" cy="160" r="20" />
            <text x="372" y="167" text-anchor="middle">{{ screen.badge }}</text>
          </g>
          <text class="see-two-label" x="494" y="128">total</text>
          <text class="see-two-total" x="494" y="168">{{ screen.total }}</text>
          <text class="see-two-verdict" x="494" y="194">followed the store</text>
          <text class="see-two-verdict is-bad" x="398" y="128">did not move</text>
        </g>
      </g>

      <!-- The line that reads the cart once -->
      <g class="see-two-cause" :class="{ 'is-shown': step === 3 }">
        <path d="M372 182 V224" />
        <rect x="70" y="224" width="500" height="30" rx="8" />
        <text x="88" y="244">const count = useCart.getState().items.length;</text>
        <text class="see-two-why" x="320" y="280" text-anchor="middle">read once, while rendering: no subscription, no second render</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.see-two text {
  font-family: var(--rs-font-mono);
}

.see-two-click rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.see-two-click circle {
  fill: var(--rs-text-faint);
  transition: fill 0.4s ease;
}

.see-two-click text {
  font-size: 12px;
  fill: var(--rs-text);
}

.see-two-click.is-now rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.see-two-click.is-now circle {
  fill: var(--rs-orange);
}

.see-two-fork {
  fill: none;
  stroke: var(--rs-border-strong);
}

.see-two-box {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.see-two-panel.is-lit .see-two-box {
  stroke: var(--rs-orange);
}

.see-two .see-two-head {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.see-two-fill {
  opacity: 0.12;
  transition: opacity 0.5s ease;
}

.see-two-panel.is-filled .see-two-fill {
  opacity: 1;
}

.see-two .see-two-type {
  font-size: 11px;
  fill: var(--rs-text-faint);
}

.see-two .see-two-action {
  font-family: var(--rs-font-display);
  font-size: 17px;
  font-weight: 600;
  fill: var(--rs-text);
}

.see-two .see-two-change {
  font-size: 13px;
  fill: var(--rs-orange-deep);
}

.see-two .see-two-value {
  font-size: 12px;
  fill: var(--rs-text-muted);
}

.see-two .see-two-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.see-two-badge circle {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.see-two-badge text {
  font-family: var(--rs-font-display);
  font-size: 19px;
  font-weight: 700;
  fill: var(--rs-text);
}

.see-two-badge.is-wrong circle {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.see-two .see-two-total {
  font-family: var(--rs-font-display);
  font-size: 26px;
  font-weight: 700;
  fill: var(--rs-text);
}

.see-two .see-two-verdict {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.see-two .see-two-verdict.is-bad {
  fill: var(--rs-orange-deep);
}

.see-two-cause {
  opacity: 0.12;
  transition: opacity 0.5s ease;
}

.see-two-cause.is-shown {
  opacity: 1;
}

.see-two-cause path {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.5;
  stroke-dasharray: 3 4;
}

.see-two-cause rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-orange);
}

.see-two-cause text {
  font-size: 13px;
  fill: var(--rs-text);
}

.see-two .see-two-why {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .see-two-fill,
  .see-two-cause,
  .see-two-box,
  .see-two-click rect,
  .see-two-badge circle {
    transition: none;
  }
}
</style>
