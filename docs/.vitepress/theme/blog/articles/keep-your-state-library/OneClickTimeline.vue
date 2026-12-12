<script setup lang="ts">
/**
 * One click, three libraries, one timeline: the page with its "Move to cart" button at the left,
 * and at the right the events one `wait_for_event` call returned for that click, in the order the
 * server returned them, each with its source, its time, what caused it and what it changed. Every
 * row is the capture's. A step only shows or lights what is already in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import { compactJson } from '../../visuals/compactJson.ts';
import type { DrawingData } from '../../visuals/types.ts';
import { changeLine, MOVE_TO_CART, SAVE_FOR_LATER, sourceOf, type ShopEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** What the source is called on its chip: a pod's reaction is a satellite. */
const CHIP: Record<string, string> = { pod: 'pod', satellite: 'reaction', redux: 'Redux', zustand: 'Zustand' };

interface Line {
  text: string;
  kind: 'cause' | 'origin' | 'change';
}

/** What the server said caused an event, then what it changed, one line each. */
function linesOf(event: ShopEvent): Line[] {
  const lines: Line[] = [];
  if (event.origin !== undefined) lines.push({ text: `origin: "${event.origin}"`, kind: 'origin' });
  if (event.action !== undefined) lines.push({ text: `action: ${compactJson({ type: event.action.type })}`, kind: 'cause' });
  if (event.triggeredBy !== undefined) lines.push({ text: `triggeredBy: ${compactJson(event.triggeredBy)}`, kind: 'cause' });
  for (const change of event.changes ?? []) lines.push({ text: changeLine(change), kind: 'change' });
  return lines;
}

const LIST_X = 236;
const LINE = 17;
const TOP = 46;
const GAP = 14;

const rows = computed(() => {
  let y = TOP;
  return MOVE_TO_CART.map((event) => {
    const lines = linesOf(event);
    const row = { event, y, lines, chip: CHIP[sourceOf(event)] ?? sourceOf(event), height: LINE * (lines.length + 1) };
    y += row.height + GAP;
    return row;
  });
});

const height = computed(() => {
  const last = rows.value[rows.value.length - 1];
  return last.y + last.height + 6;
});

/** The saved list on the page before the click (what "Save for later" put there) and after it. */
const savedBefore = (SAVE_FOR_LATER[0]?.changes?.[0]?.after as { items?: string[] } | undefined)?.items?.length ?? 0;
const savedAfter = savedBefore - (MOVE_TO_CART[0]?.changes ?? []).filter((change) => !('after' in change)).length;
const itemsOf = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;
const cartAfter = (MOVE_TO_CART.find((event) => sourceOf(event) === 'redux')?.changes ?? []).filter((change) => !('before' in change)).length;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="keep-click" :viewBox="`0 0 640 ${height}`" role="img" :aria-label="data.alt">
      <!-- The page, drawn: the click is the capture's, the page is not -->
      <g class="keep-page">
        <rect x="0" y="10" width="200" height="200" rx="10" class="keep-page-frame" />
        <line x1="0" x2="200" y1="36" y2="36" class="keep-page-rule" />
        <circle v-for="dot in 3" :key="dot" :cx="10 + dot * 10" cy="23" r="3" class="keep-page-dot" />
        <text x="16" y="62" class="keep-page-heading">Saved for later</text>
        <text x="16" y="84" class="keep-page-count" :class="{ 'is-gone': step >= 1 }">{{ itemsOf(savedBefore) }}</text>
        <text x="16" y="84" class="keep-page-count is-after" :class="{ 'is-gone': step < 1 }">{{ itemsOf(savedAfter) }}</text>
        <rect x="16" y="98" width="168" height="40" rx="8" class="keep-page-item" :class="{ 'is-gone': step >= 1 }" />
        <text x="28" y="123" class="keep-page-item-name" :class="{ 'is-gone': step >= 1 }">fuel-cell</text>
        <g class="keep-button" :class="{ 'is-pressed': step === 0 }">
          <rect x="16" y="150" width="168" height="34" rx="17" />
          <text x="100" y="171" text-anchor="middle">Move to cart</text>
        </g>
        <circle cx="166" cy="167" r="17" class="keep-ring" :class="{ 'is-shown': step === 0 }" />
        <text x="100" y="232" text-anchor="middle" class="keep-page-cart" :class="{ 'is-gone': step >= 3 }">Cart (0)</text>
        <text x="100" y="232" text-anchor="middle" class="keep-page-cart is-lit" :class="{ 'is-gone': step < 3 }">Cart ({{ cartAfter }})</text>
      </g>

      <text class="rv-quiet" :x="LIST_X" y="22">wait_for_event, detail: changes</text>
      <line :x1="LIST_X + 6" :x2="LIST_X + 6" :y1="TOP - 4" :y2="height - 10" class="keep-spine" />

      <g
        v-for="(row, index) in rows"
        :key="row.event.id"
        class="keep-row"
        :class="{ 'is-shown': step >= index + 1, 'is-new': step === index + 1, 'is-quiet': step === 5 && index > 0 }"
      >
        <circle :cx="LIST_X + 6" :cy="row.y + 9" r="5" class="keep-row-dot" />
        <rect :x="LIST_X + 22" :y="row.y - 3" width="70" height="19" rx="9.5" class="keep-chip" :class="`is-${sourceOf(row.event)}`" />
        <text :x="LIST_X + 57" :y="row.y + 10.5" text-anchor="middle" class="keep-chip-text">{{ row.chip }}</text>
        <text :x="LIST_X + 102" :y="row.y + 11" class="keep-type">{{ row.event.type }}</text>
        <text :x="640" :y="row.y + 11" text-anchor="end" class="keep-time">{{ row.event.msSinceSessionStart }} ms</text>
        <g v-for="(line, lineIndex) in row.lines" :key="line.text">
          <rect
            v-if="line.kind === 'origin'"
            :x="LIST_X + 96"
            :y="row.y + LINE * (lineIndex + 1) - 1"
            width="222"
            height="18"
            rx="5"
            class="keep-origin-ring"
            :class="{ 'is-shown': step === 5 }"
          />
          <text :x="LIST_X + 102" :y="row.y + LINE * (lineIndex + 1) + 12" class="keep-line" :class="`is-${line.kind}`">{{ line.text }}</text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.keep-page-frame {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.keep-page-rule {
  stroke: var(--rs-border);
}

.keep-page-dot {
  fill: var(--rs-border-strong);
}

.rv-stage svg .keep-page-heading {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
}

.rv-stage svg .keep-page-count {
  font-size: 11px;
  fill: var(--rs-text-faint);
}

.keep-page-item {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.rv-stage svg .keep-page-item-name {
  font-size: 12px;
}

.keep-page-count,
.keep-page-item,
.keep-page-item-name,
.keep-ring,
.keep-origin-ring,
.keep-row {
  transition: opacity 0.45s ease;
}

.is-gone {
  opacity: 0;
}

.keep-button rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}

.rv-stage svg .keep-button text {
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  font-weight: 600;
}

.keep-button.is-pressed rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.keep-ring {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 2;
  opacity: 0;
}

.keep-ring.is-shown {
  opacity: 0.9;
}

.rv-stage svg .keep-page-cart {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
  fill: var(--rs-text-faint);
  transition: opacity 0.45s ease;
}

.rv-stage svg .keep-page-cart.is-lit {
  fill: var(--rs-text);
}

.keep-spine {
  stroke: var(--rs-border-strong);
  stroke-dasharray: 2 4;
}

.keep-row {
  opacity: 0.2;
}

.keep-row.is-shown {
  opacity: 1;
}

.keep-row.is-quiet {
  opacity: 0.55;
}

.keep-row-dot {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  stroke-width: 1.5;
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}

.keep-row.is-shown .keep-row-dot {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.keep-chip {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.keep-chip.is-pod,
.keep-chip.is-satellite {
  fill: var(--rs-orange-soft);
  stroke: rgba(246, 130, 31, 0.6);
}

.rv-stage svg .keep-chip-text {
  font-size: 10px;
  letter-spacing: 0.04em;
  fill: var(--rs-text-muted);
}

.rv-stage svg .keep-type {
  font-size: 12.5px;
  font-weight: 600;
}

.rv-stage svg .keep-row.is-new .keep-type {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .keep-time {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .keep-line {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .keep-line.is-origin {
  fill: var(--rs-orange-deep);
}

.keep-origin-ring {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 1.2;
  opacity: 0;
}

.keep-origin-ring.is-shown {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .keep-page-count,
  .keep-page-item,
  .keep-page-item-name,
  .keep-ring,
  .keep-origin-ring,
  .keep-row,
  .keep-row-dot,
  .keep-button rect,
  .keep-page-cart {
    transition: none;
  }
}
</style>
