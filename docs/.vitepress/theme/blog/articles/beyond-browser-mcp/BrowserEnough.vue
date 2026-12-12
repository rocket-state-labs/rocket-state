<script setup lang="ts">
/**
 * When the browser answers first: the page's counter before and after the click on "Add fuel cell",
 * as the browser tool read it in the recorded session, beside the state event that confirmed it.
 * A step only swaps, shows or lights a part.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { ADDED, AFTER_ADD_PAGE, BEFORE_PAGE, STATUS, pageLine, textOf } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const before = textOf(pageLine(BEFORE_PAGE, 'generic'));
const after = textOf(pageLine(AFTER_ADD_PAGE, 'generic'));
const change = (ADDED.changes ?? [])[0];
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="be-enough" viewBox="0 0 640 210" role="img" :aria-label="data.alt">
      <!-- The page, as the browser tool reads it -->
      <rect class="be-window" x="0" y="0" width="300" height="200" rx="12" />
      <line class="be-rule" x1="0" x2="300" y1="28" y2="28" />
      <text class="be-small" x="14" y="19">the page · browser tool</text>
      <text class="be-heading" x="22" y="62">{{ STATUS.app }}</text>
      <g class="be-button" :class="{ 'is-pressed': step === 0 }">
        <rect x="22" y="80" width="140" height="38" rx="9" />
        <text x="92" y="104" text-anchor="middle">Add fuel cell</text>
      </g>
      <text class="be-count" :class="{ 'is-shown': step === 0 }" x="22" y="160">{{ before }}</text>
      <text class="be-count is-after" :class="{ 'is-shown': step >= 1 }" x="22" y="160">{{ after }}</text>
      <g class="be-check" :class="{ 'is-shown': step >= 1 }">
        <circle cx="150" cy="154" r="12" />
        <path d="M144 154.5l4.2 4.2 7.6-8.4" />
      </g>

      <!-- The state event -->
      <g class="be-event" :class="{ 'is-shown': step >= 2 }">
        <rect x="330" y="40" width="310" height="120" rx="12" />
        <text class="be-small" x="346" y="64">state tool · wait_for_event</text>
        <text class="be-tool" x="346" y="92">{{ ADDED.type }} · {{ ADDED.action?.type }}</text>
        <text class="be-code" x="346" y="116">{{ change?.path }} + {{ JSON.stringify(change?.after) }}</text>
        <text class="be-code" x="346" y="140">at {{ ADDED.msSinceSessionStart }} ms</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.be-window {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.be-rule {
  stroke: var(--rs-border);
}

.be-enough .be-small {
  font-size: 9.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.be-enough .be-heading {
  font-family: var(--rs-font-display);
  font-size: 16px;
  font-weight: 700;
}

.be-button rect {
  fill: var(--rs-text);
  stroke: var(--rs-text);
  stroke-width: 1.5;
  transition: stroke 0.35s ease;
}

.be-button.is-pressed rect {
  stroke: var(--rs-orange);
  stroke-width: 3;
}

.be-enough .be-button text {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-paper);
}

.be-enough .be-count {
  font-family: var(--rs-font-display);
  font-size: 20px;
  font-weight: 700;
  opacity: 0;
  transition: opacity 0.35s ease;
}

.be-enough .be-count.is-shown {
  opacity: 1;
}

.be-check {
  opacity: 0;
  transition: opacity 0.35s ease;
}

.be-check.is-shown {
  opacity: 1;
}

.be-check circle {
  fill: var(--rs-green);
}

.be-check path {
  fill: none;
  stroke: #ffffff;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.be-event {
  opacity: 0.15;
  transition: opacity 0.45s ease;
}

.be-event.is-shown {
  opacity: 1;
}

.be-event rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-orange);
}

.be-enough .be-tool {
  font-size: 12px;
  font-weight: 600;
}

.be-enough .be-code {
  font-size: 11px;
  fill: var(--rs-text-muted);
}
</style>
