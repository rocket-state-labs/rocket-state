<script setup lang="ts">
/**
 * One page of events, one answer: the first page after the cursor, as the capture holds it (each
 * clock tick a pale dot, the click an orange one), the three filters that each leave the click
 * alone, and the click's event with the size of the reply before and after. A step only shows,
 * dims or lights a part.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { inWords } from '../capture.ts';
import { CLICK_EVENT, PAGE_EVENTS, PAGE_HAS_MORE, SIZES } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const SPACING = 600 / Math.max(PAGE_EVENTS.length, 1);
const xOf = (index: number) => 20 + index * SPACING;
const dots = PAGE_EVENTS.map((event, index) => ({ x: xOf(index), isClick: event === CLICK_EVENT, label: event.type.replace(/^zustand\//, '') }));
const click = dots.find((dot) => dot.isClick);
const GATES = ['except: { label: "Clock" }', 'label: "Shop"', 'path: "Shop.cart"'];
const gateX = (index: number) => 16 + index * 206;
const changes = (CLICK_EVENT?.changes ?? []).map((change) => {
  const path = change.path.replace(/^Shop\./, '');
  if (!('before' in change)) return `+ ${path} ${JSON.stringify(change.after)}`;
  return `${path} ${JSON.stringify(change.before)} → ${JSON.stringify(change.after)}`;
});
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="te-page" viewBox="0 0 640 262" role="img" :aria-label="data.alt">
      <text class="te-small" x="12" y="14">wait_for_event, no filter · page one</text>
      <text class="te-small" x="628" y="14" text-anchor="end">hasMore: {{ PAGE_HAS_MORE }}</text>
      <line class="te-axis" x1="12" x2="628" y1="44" y2="44" />
      <g v-for="(dot, index) in dots" :key="index" class="te-dot" :class="{ 'is-click': dot.isClick, 'is-dim': step >= 1 && !dot.isClick }">
        <circle :cx="dot.x" cy="44" :r="dot.isClick ? 9 : 7" />
      </g>
      <text v-if="click" class="te-click" :x="click.x" y="72" text-anchor="middle">{{ CLICK_EVENT?.action?.type }}</text>
      <text class="te-small te-legend" x="12" y="72">pale: Clock ticks</text>

      <!-- The three filters, each leaving the click alone -->
      <g v-for="(gate, index) in GATES" :key="gate" class="te-gate" :class="{ 'is-shown': step >= 1 }">
        <path v-if="click" class="te-lead" :d="`M${click.x} 80 C ${click.x} 96, ${gateX(index) + 92} 92, ${gateX(index) + 92} 104`" />
        <rect :x="gateX(index)" y="104" width="184" height="28" rx="14" />
        <text :x="gateX(index) + 92" y="122" text-anchor="middle">{{ gate }}</text>
        <path class="te-lead" :d="`M${gateX(index) + 92} 132 C ${gateX(index) + 92} 146, 320 140, 320 156`" />
      </g>

      <!-- The answer -->
      <g class="te-card" :class="{ 'is-shown': step >= 1 }">
        <rect x="120" y="156" width="400" height="92" rx="10" />
        <text class="te-strong" x="136" y="180">Shop · {{ CLICK_EVENT?.action?.type }}</text>
        <text v-for="(line, index) in changes" :key="line" class="te-code" x="136" :y="202 + index * 18">{{ line }}</text>
      </g>
      <g class="te-count" :class="{ 'is-lit': step >= 2 }">
        <text x="530" y="190">{{ inWords(SIZES.waitAll) }}</text>
        <text x="530" y="212">→ {{ inWords(SIZES.waitLabel) }}</text>
        <text class="te-small" x="530" y="232">characters</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.te-page .te-small {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.te-axis {
  stroke: var(--rs-border);
}

.te-dot circle {
  fill: var(--rs-border-strong);
  stroke: var(--rs-paper);
  stroke-width: 2;
  transition: opacity 0.45s ease;
}

.te-dot.is-click circle {
  fill: var(--rs-orange);
}

.te-dot.is-dim circle {
  opacity: 0.22;
}

.te-page .te-click {
  font-size: 11px;
  font-weight: 600;
  fill: var(--rs-orange-deep);
}

.te-gate,
.te-card {
  opacity: 0.18;
  transition: opacity 0.45s ease;
}

.te-gate.is-shown,
.te-card.is-shown {
  opacity: 1;
}

.te-gate rect {
  fill: var(--rs-paper);
  stroke: var(--rs-orange);
}

.te-page .te-gate text {
  font-size: 11px;
  fill: var(--rs-text);
}

.te-lead {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.2;
  stroke-dasharray: 3 3;
}

.te-card rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.te-page .te-strong {
  font-size: 12px;
  font-weight: 600;
}

.te-page .te-code {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.te-count {
  opacity: 0.18;
  transition: opacity 0.45s ease;
}

.te-count.is-lit {
  opacity: 1;
}

.te-page .te-count text {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 700;
}

.te-page .te-count text:nth-child(2) {
  fill: var(--rs-orange-deep);
}
</style>
