<script setup lang="ts">
/**
 * The filters of "How to Debug React Applications With OpenAI Codex", drawn as the small tree they
 * are, beside the list the page showed: Fuel chosen, then "In stock only" ticked, when the write
 * named `filters/inStockToggled` replaced the object and the category leaf fell away while the
 * list filled with products of other categories. Every value is the capture's (`story.ts`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CATEGORY_EVENT, FILTERS_BEFORE, LISTED, TICK_EVENT } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const chosen = CATEGORY_EVENT.changes?.[0]?.after;
const flipped = TICK_EVENT.changes?.find((change) => change.path.endsWith('inStockOnly'));
const removed = TICK_EVENT.changes?.find((change) => !('after' in change));
const isOther = (name: string) => !LISTED.fuel.includes(name);
const json = (value: unknown) => JSON.stringify(value);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="cx-tree" viewBox="0 0 640 300" role="img" :aria-label="data.alt">
      <!-- The page -->
      <rect class="cx-page" x="10" y="10" width="252" height="232" rx="12" />
      <text class="cx-head" x="26" y="32">page · read back</text>
      <rect class="cx-select" x="26" y="46" width="104" height="28" rx="6" />
      <text class="cx-control" x="38" y="65">Fuel ▾</text>
      <rect class="cx-box" :class="{ 'is-ticked': step >= 1 }" x="144" y="52" width="16" height="16" rx="4" />
      <path class="cx-tick" :class="{ 'is-shown': step >= 1 }" d="M148 60.5l3 3 5.5-6.5" />
      <text class="cx-control" x="168" y="65">In stock only</text>
      <g class="cx-list" :class="{ 'is-shown': step === 0 }">
        <text v-for="(name, index) in LISTED.fuel" :key="name" class="cx-item" x="26" :y="108 + index * 30">{{ name }}</text>
      </g>
      <g class="cx-list" :class="{ 'is-shown': step >= 1 }">
        <text v-for="(name, index) in LISTED.ticked" :key="name" class="cx-item" :class="{ 'is-other': isOther(name) }" x="26" :y="108 + index * 30">{{ name }}</text>
      </g>

      <!-- The filters, as a tree -->
      <text class="cx-head" x="296" y="32">state · Catalog.filters</text>
      <rect class="cx-node" x="296" y="46" width="150" height="34" rx="8" />
      <text class="cx-key" x="310" y="68">filters</text>
      <path class="cx-branch" d="M330 80 V112 H400 M330 112 V178 H400" />
      <rect class="cx-leaf" x="400" y="96" width="220" height="32" rx="8" />
      <text class="cx-key" x="414" y="117">inStockOnly: <tspan class="cx-value" :class="{ 'is-flipped': step >= 1 }">{{ step >= 1 ? json(flipped?.after) : json(flipped?.before) }}</tspan></text>
      <g class="cx-gone" :class="{ 'is-gone': step >= 1 }">
        <rect class="cx-leaf is-category" x="400" y="162" width="220" height="32" rx="8" />
        <text class="cx-key" x="414" y="183">category: <tspan class="cx-value">{{ json(chosen) }}</tspan></text>
      </g>
      <text class="cx-note" :class="{ 'is-shown': step >= 1 }" x="404" y="214">{{ removed?.path.replace('Catalog.filters.', '') }}: before {{ json(removed?.before) }}, no after</text>

      <!-- The write -->
      <g class="cx-write" :class="{ 'is-shown': step === 2 }">
        <rect x="10" y="254" width="620" height="38" rx="9" />
        <text class="cx-code" x="24" y="277">{{ TICK_EVENT.action?.type }}: filters: { inStockOnly: … }</text>
        <text class="cx-code is-result" x="616" y="277" text-anchor="end">get_state → {{ json(FILTERS_BEFORE.state) }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.cx-tree text {
  font-family: var(--rs-font-mono);
}

.cx-page,
.cx-node,
.cx-leaf {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.cx-tree .cx-head {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.cx-select {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.cx-tree .cx-control {
  font-family: var(--rs-font-body);
  font-size: 12px;
  fill: var(--rs-text);
}

.cx-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.cx-box.is-ticked {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.cx-tick {
  fill: none;
  stroke: #ffffff;
  stroke-width: 2;
  stroke-linecap: round;
  opacity: 0;
  transition: opacity 0.4s ease;
}

.cx-tick.is-shown {
  opacity: 1;
}

.cx-list {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.cx-list.is-shown {
  opacity: 1;
}

.cx-tree .cx-item {
  font-family: var(--rs-font-body);
  font-size: 14px;
  fill: var(--rs-text);
}

.cx-tree .cx-item.is-other {
  fill: var(--rs-orange-deep);
}

.cx-branch {
  fill: none;
  stroke: var(--rs-border-strong);
}

.cx-tree .cx-key {
  font-size: 12.5px;
  fill: var(--rs-text);
}

.cx-tree .cx-value {
  fill: var(--rs-text-muted);
}

.cx-tree .cx-value.is-flipped {
  fill: var(--rs-orange-deep);
}

.cx-gone {
  transition: opacity 0.5s ease;
}

.cx-gone.is-gone {
  opacity: 0.4;
}

.cx-gone.is-gone .cx-leaf {
  stroke: var(--rs-orange);
  stroke-dasharray: 4 4;
  fill: none;
}

.cx-tree .cx-note {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
  opacity: 0;
  transition: opacity 0.45s ease;
}

.cx-tree .cx-note.is-shown {
  opacity: 1;
}

.cx-write {
  opacity: 0.12;
  transition: opacity 0.45s ease;
}

.cx-write.is-shown {
  opacity: 1;
}

.cx-write rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-orange);
}

.cx-tree .cx-code {
  font-size: 11.5px;
  fill: var(--rs-text);
}

.cx-tree .cx-code.is-result {
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .cx-box,
  .cx-tick,
  .cx-list,
  .cx-gone,
  .cx-note,
  .cx-write {
    transition: none;
  }
}
</style>
