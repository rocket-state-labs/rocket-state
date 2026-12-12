<script setup lang="ts">
/**
 * "One click, in order": the events the second click on Add returned, top to bottom, each linked
 * to what woke it (`triggeredBy`), and beside them the two pieces of the screen the last two
 * events are. Every row is in place from the first frame; a step lights rows and links.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { SCREEN_AFTER, SCREEN_AFTER_FIRST, SECOND_ADD, type SliceEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const ROW = { x: 46, width: 384, height: 42, gap: 10, top: 8 };
const rowY = (index: number) => ROW.top + index * (ROW.height + ROW.gap);

/** A change in a few words: `quantity 1 → 2`. */
function changeText(event: SliceEvent): string {
  const change = event.changes?.[0];
  const changed = change === undefined ? '' : `${change.path.split('.').pop()} ${String(change.before)} → ${String(change.after)}`;
  if (event.origin !== undefined) return `origin ${event.origin} · ${changed}`;
  if (change === undefined) return `triggered by ${(event.triggeredBy ?? []).join(', ')}`;
  return changed;
}

/** The step a row lights in: the write first, then what it recalculated, then what it rendered. */
function stepOf(event: SliceEvent): number {
  if (event.type.startsWith('pod/')) return 0;
  if (event.type.startsWith('computedPod/')) return 1;
  return 2;
}

/** Each `triggeredBy` as a link from the row that woke it to the row it woke. */
const LINKS = SECOND_ADD.flatMap((event, index) =>
  (event.triggeredBy ?? []).map((cause) => {
    const from = SECOND_ADD.findIndex((candidate) => {
      const name = candidate.type.split('/').slice(1).join('/');
      return cause === name || cause.startsWith(`${name}.`);
    });
    return { from, to: index, step: stepOf(event) };
  }),
).filter((link) => link.from !== -1);

function linkPath(from: number, to: number): string {
  const startY = rowY(from) + ROW.height / 2;
  const endY = rowY(to) + ROW.height / 2;
  const reach = 12 + (to - from) * 8;
  return `M${ROW.x} ${startY} C${ROW.x - reach} ${startY} ${ROW.x - reach} ${endY} ${ROW.x} ${endY}`;
}

const BROWSER = { x: 462, y: 40, width: 178, height: 170 };
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="cc-chain" :viewBox="`0 0 640 ${rowY(SECOND_ADD.length) + 4}`" role="img" :aria-label="data.alt">
      <path v-for="link in LINKS" :key="`${link.from}-${link.to}`" class="cc-link" :class="{ 'is-shown': step >= link.step, 'is-lit': step === link.step }" :d="linkPath(link.from, link.to)" />
      <g v-for="(event, index) in SECOND_ADD" :key="index" class="cc-row" :class="{ 'is-shown': step >= stepOf(event), 'is-lit': step === stepOf(event), 'is-write': stepOf(event) === 0 }">
        <rect :x="ROW.x" :y="rowY(index)" :width="ROW.width" :height="ROW.height" rx="10" />
        <text class="cc-type" :x="ROW.x + 14" :y="rowY(index) + 18">{{ event.type }}</text>
        <text class="cc-change" :x="ROW.x + 14" :y="rowY(index) + 34">{{ changeText(event) }}</text>
      </g>

      <g class="cc-browser">
        <rect :x="BROWSER.x" :y="BROWSER.y" :width="BROWSER.width" :height="BROWSER.height" rx="12" />
        <line :x1="BROWSER.x" :x2="BROWSER.x + BROWSER.width" :y1="BROWSER.y + 28" :y2="BROWSER.y + 28" />
        <circle v-for="dot in 3" :key="dot" :cx="BROWSER.x + 8 + dot * 10" :cy="BROWSER.y + 14" r="3" />
        <text class="cc-label" :x="BROWSER.x + 16" :y="BROWSER.y + 56">BADGE</text>
        <text class="cc-label" :x="BROWSER.x + 16" :y="BROWSER.y + 116">TOTAL</text>
        <g class="cc-value" :class="{ 'is-shown': step < 2 }">
          <text :x="BROWSER.x + 16" :y="BROWSER.y + 80">{{ SCREEN_AFTER_FIRST.badge }}</text>
          <text :x="BROWSER.x + 16" :y="BROWSER.y + 140">{{ SCREEN_AFTER_FIRST.total }}</text>
        </g>
        <g class="cc-value is-new" :class="{ 'is-shown': step === 2 }">
          <text :x="BROWSER.x + 16" :y="BROWSER.y + 80">{{ SCREEN_AFTER.badge }}</text>
          <text :x="BROWSER.x + 16" :y="BROWSER.y + 140">{{ SCREEN_AFTER.total }}</text>
        </g>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.cc-row {
  opacity: 0.22;
  transition: opacity 0.45s ease;
}

.cc-row.is-shown {
  opacity: 1;
}

.cc-row rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.cc-row.is-lit rect {
  stroke: var(--rs-text-muted);
}

.cc-row.is-write rect {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.rv-stage svg .cc-type {
  font-size: 12px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .cc-change {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .cc-row.is-write .cc-change {
  fill: var(--rs-orange);
}

.cc-link {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 1.4;
  opacity: 0;
  transition:
    opacity 0.45s ease,
    stroke 0.4s ease;
}

.cc-link.is-shown {
  opacity: 1;
}

.cc-link.is-lit {
  stroke: var(--rs-orange);
}

.cc-browser rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.cc-browser line {
  stroke: var(--rs-border-strong);
}

.cc-browser circle {
  fill: var(--rs-border-strong);
}

.rv-stage svg .cc-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  fill: var(--rs-text-faint);
}

.cc-value {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.cc-value.is-shown {
  opacity: 1;
}

.rv-stage svg .cc-value text {
  font-family: var(--rs-font-display);
  font-size: 18px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .cc-value.is-new text {
  fill: var(--rs-orange);
}
</style>
