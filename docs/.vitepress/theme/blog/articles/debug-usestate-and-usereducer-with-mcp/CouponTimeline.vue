<script setup lang="ts">
/**
 * The coupon bug as its capture tells it: the shopper's four steps on an axis, the events each
 * one returned stacked above it as chips, and the page as it looked after it below. The coupon
 * draft's `ended` after "add antenna" is the one the story is about, drawn orange; the first
 * click's `ended` happened too, when the box was empty, and is drawn plain. "Click Apply"
 * returned no event: an empty, dashed slot.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import type { CapturedChange } from '../capture.ts';
import { BUG_STEPS, changeLine, labelOf, type HookEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const COLUMN = 160;
const CHIP = { width: 148, height: 36, gap: 6 };
const MOST = Math.max(...BUG_STEPS.map((step) => step.events.length));
const AXIS_Y = 16 + MOST * (CHIP.height + CHIP.gap) + 14;
const PAGE_Y = AXIS_Y + 34;
const HEIGHT = PAGE_Y + 70;
/** The step whose `ended` is the culprit: the one after which the box was emptied. */
const CULPRIT = BUG_STEPS.findIndex((step, index) => index > 0 && BUG_STEPS[index - 1].box !== '' && step.box === '');

/** What a chip says under its label: `ended`, or the change with the label taken off its path. */
function chipText(event: HookEvent): string {
  if (event.ended === true) return 'ended';
  const label = labelOf(event);
  const shortLine = (change: CapturedChange) => changeLine({ ...change, path: change.path.slice(label.length) }).replace(/\s+/g, ' ').trim();
  return (event.changes ?? []).map(shortLine).join(', ');
}

const columns = BUG_STEPS.map((step, index) => {
  const centre = index * COLUMN + COLUMN / 2;
  // Chips stack upward from the axis, the first event lowest
  const chips = step.events.map((event, order) => ({
    event,
    label: labelOf(event),
    text: chipText(event),
    origin: event.origin,
    x: centre - CHIP.width / 2,
    y: AXIS_Y - 14 - (order + 1) * (CHIP.height + CHIP.gap) + CHIP.gap,
    isCulprit: index === CULPRIT && event.ended === true,
  }));
  return { step, index, centre, chips };
});
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg :viewBox="`0 0 640 ${HEIGHT}`" role="img" :aria-label="data.alt" class="ct-drawing">
      <line class="ct-axis" x1="10" x2="630" :y1="AXIS_Y" :y2="AXIS_Y" />
      <!-- The axis is run up to each step a segment at a time: a step only lights what is in place -->
      <line
        v-for="column in columns"
        :key="`run-${column.index}`"
        class="ct-axis-run"
        :class="{ 'is-run': column.index <= step }"
        :x1="column.index === 0 ? 10 : column.centre - COLUMN"
        :x2="column.centre"
        :y1="AXIS_Y"
        :y2="AXIS_Y"
      />

      <g
        v-for="column in columns"
        :key="column.index"
        class="ct-column"
        :class="{ 'is-reached': column.index <= step, 'is-now': column.index === step, 'is-culprit-step': column.index === CULPRIT }"
      >
        <g v-for="(chip, order) in column.chips" :key="order" class="ct-chip" :class="{ 'is-culprit': chip.isCulprit, 'is-ended': chip.event.ended === true }" :style="{ '--ct-order': order }">
          <rect :x="chip.x" :y="chip.y" :width="CHIP.width" :height="CHIP.height" rx="8" />
          <text class="ct-chip-label" :x="chip.x + 10" :y="chip.y + 14">{{ chip.label }}</text>
          <text v-if="chip.origin" class="ct-chip-origin" :x="chip.x + CHIP.width - 9" :y="chip.y + 14" text-anchor="end">{{ chip.origin }}</text>
          <text class="ct-chip-text" :x="chip.x + 10" :y="chip.y + 29">{{ chip.text }}</text>
        </g>
        <g v-if="column.chips.length === 0" class="ct-empty">
          <rect :x="column.centre - CHIP.width / 2" :y="AXIS_Y - 14 - CHIP.height" :width="CHIP.width" :height="CHIP.height" rx="8" />
          <text :x="column.centre" :y="AXIS_Y - 14 - CHIP.height / 2 + 4" text-anchor="middle">no event, timed out</text>
        </g>

        <circle class="ct-marker" :cx="column.centre" :cy="AXIS_Y" r="6.5" />
        <text class="ct-action" :x="column.centre" :y="AXIS_Y + 22" text-anchor="middle">{{ column.step.action }}</text>

        <g class="ct-page">
          <rect class="ct-page-frame" :x="column.centre - 66" :y="PAGE_Y" width="132" height="60" rx="8" />
          <rect class="ct-box" :x="column.centre - 56" :y="PAGE_Y + 9" width="112" height="20" rx="4" />
          <text class="ct-box-text" :class="{ 'is-empty': column.step.box === '' }" :x="column.centre - 49" :y="PAGE_Y + 23">{{ column.step.box === '' ? 'empty' : column.step.box }}</text>
          <text class="ct-total" :x="column.centre - 56" :y="PAGE_Y + 47">{{ column.step.lines[1] }}</text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.ct-axis {
  stroke: var(--rs-border-strong);
  stroke-width: 2;
}

.ct-axis-run {
  stroke: var(--rs-text);
  stroke-width: 2;
  stroke-linecap: round;
  opacity: 0;
  transition: opacity 0.4s ease;
}

.ct-axis-run.is-run {
  opacity: 1;
}

.ct-column {
  opacity: 0.22;
  transition: opacity 0.45s ease;
}

.ct-column.is-reached {
  opacity: 0.62;
}

.ct-column.is-now {
  opacity: 1;
}

.ct-chip rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.ct-chip {
  opacity: 0;
  transition: opacity 0.35s ease;
  transition-delay: calc(var(--ct-order) * 110ms + 120ms);
}

.ct-column.is-reached .ct-chip {
  opacity: 1;
}

.rv-stage svg .ct-chip-label {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .ct-chip-origin {
  font-size: 9px;
  fill: var(--rs-accent);
}

.rv-stage svg .ct-chip-text {
  font-size: 11px;
  fill: var(--rs-text);
}

.rv-stage svg .ct-chip.is-ended .ct-chip-text {
  font-style: italic;
  fill: var(--rs-text-muted);
}

.ct-chip.is-culprit rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .ct-chip.is-culprit .ct-chip-text,
.rv-stage svg .ct-chip.is-culprit .ct-chip-label {
  fill: var(--rs-orange-deep);
  font-weight: 600;
  font-style: normal;
}

.ct-empty rect {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 4;
}

.rv-stage svg .ct-empty text {
  font-size: 10.5px;
  font-style: italic;
  fill: var(--rs-text-faint);
}

.ct-marker {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  stroke-width: 2;
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.ct-column.is-reached .ct-marker {
  fill: var(--rs-text);
  stroke: var(--rs-text);
}

.ct-column.is-reached.is-culprit-step .ct-marker {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.rv-stage svg .ct-action {
  font-size: 11.5px;
  font-weight: 600;
}

.ct-page-frame {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.ct-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.ct-column.is-reached.is-culprit-step .ct-box {
  stroke: var(--rs-orange);
}

.rv-stage svg .ct-box-text {
  font-size: 11px;
  font-weight: 600;
}

.rv-stage svg .ct-box-text.is-empty {
  font-weight: 400;
  font-style: italic;
  fill: var(--rs-text-ghost);
}

.rv-stage svg .ct-total {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .ct-axis-run,
  .ct-column,
  .ct-chip,
  .ct-marker {
    transition: none;
  }
}
</style>
