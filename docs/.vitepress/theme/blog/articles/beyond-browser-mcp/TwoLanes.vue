<script setup lang="ts">
/**
 * The same click, two lanes: what the browser tool read above, what the state tool read below,
 * as the recorded session has them. Before the clicks a cursor; the click on "Add fuel cell" moves
 * both lanes; the click on "Save gift note" moves the page alone. Every card is in place from the
 * first frame; a step only shows or lights it.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { ADDED, AFTER_ADD_PAGE, BEFORE_PAGE, BUG_STATE, SAVED_PAGE, SAVE_WAIT, STATUS, pageLine, textOf } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const COLUMNS = [
  { x: 74, width: 160, title: 'before the clicks' },
  { x: 248, width: 160, title: 'click: Add fuel cell' },
  { x: 432, width: 206, title: 'click: Save gift note' },
];
const LANES = { browser: 50, state: 150 };
const itemsBefore = textOf(pageLine(BEFORE_PAGE, 'generic'));
const itemsAfter = textOf(pageLine(AFTER_ADD_PAGE, 'generic'));
const saved = textOf(pageLine(SAVED_PAGE, 'status'));
const added = (ADDED.changes ?? [])[0];
const waited = SAVE_WAIT.result as { events: unknown[]; timedOut: boolean };
const note = JSON.stringify(BUG_STATE.giftNote);
const shown = (step: number, from: number) => ({ 'is-shown': step >= from, 'is-current': step === from });
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="tl-lanes" viewBox="0 0 640 300" role="img" :aria-label="data.alt">
      <text class="tl-lane" x="0" :y="LANES.browser + 30">browser</text>
      <text class="tl-lane" x="0" :y="LANES.state + 30">state</text>
      <line class="tl-rule" x1="0" x2="640" y1="128" y2="128" />
      <text v-for="column in COLUMNS" :key="column.title" class="tl-head" :x="column.x" y="16">{{ column.title }}</text>

      <!-- The click on Save gift note, across both lanes -->
      <g class="tl-click" :class="shown(step, 2)">
        <line x1="422" x2="422" y1="26" y2="292" />
        <circle cx="422" cy="26" r="4" />
      </g>

      <!-- Before the clicks -->
      <g class="tl-card" :class="shown(step, 0)">
        <rect :x="COLUMNS[0].x" :y="LANES.browser" :width="COLUMNS[0].width" height="46" rx="8" />
        <text class="tl-text" :x="COLUMNS[0].x + 12" :y="LANES.browser + 28">{{ itemsBefore }}</text>
      </g>
      <g class="tl-card" :class="shown(step, 0)">
        <rect :x="COLUMNS[0].x" :y="LANES.state" :width="COLUMNS[0].width" height="58" rx="8" />
        <text class="tl-tool" :x="COLUMNS[0].x + 12" :y="LANES.state + 20">status</text>
        <text class="tl-code" :x="COLUMNS[0].x + 12" :y="LANES.state + 42">cursor …{{ STATUS.cursor.slice(-10) }}</text>
      </g>

      <!-- A click that reaches the state -->
      <g class="tl-card" :class="shown(step, 1)">
        <rect :x="COLUMNS[1].x" :y="LANES.browser" :width="COLUMNS[1].width" height="46" rx="8" />
        <text class="tl-text" :x="COLUMNS[1].x + 12" :y="LANES.browser + 28">{{ itemsAfter }}</text>
      </g>
      <g class="tl-card is-event" :class="shown(step, 1)">
        <rect :x="COLUMNS[1].x" :y="LANES.state" :width="COLUMNS[1].width" height="58" rx="8" />
        <text class="tl-tool" :x="COLUMNS[1].x + 12" :y="LANES.state + 20">{{ ADDED.action?.type }}</text>
        <text class="tl-code" :x="COLUMNS[1].x + 12" :y="LANES.state + 42">{{ added?.path.replace(/^Cart\./, '') }} + {{ JSON.stringify(added?.after) }}</text>
      </g>

      <!-- The page: saved -->
      <g class="tl-card is-saved" :class="shown(step, 3)">
        <rect :x="COLUMNS[2].x" :y="LANES.browser" :width="COLUMNS[2].width" height="46" rx="8" />
        <text class="tl-text tl-saved" :x="COLUMNS[2].x + 12" :y="LANES.browser + 28">{{ saved }}</text>
      </g>

      <!-- The state: no event, and the note empty -->
      <g class="tl-card is-none" :class="shown(step, 4)">
        <rect :x="COLUMNS[2].x" :y="LANES.state" :width="COLUMNS[2].width" height="40" rx="8" />
        <text class="tl-code" :x="COLUMNS[2].x + 12" :y="LANES.state + 25">events: {{ JSON.stringify(waited.events) }}, timedOut: {{ waited.timedOut }}</text>
      </g>
      <g class="tl-card is-empty" :class="shown(step, 5)">
        <rect :x="COLUMNS[2].x" :y="LANES.state + 52" :width="COLUMNS[2].width" height="40" rx="8" />
        <text class="tl-code tl-strong" :x="COLUMNS[2].x + 12" :y="LANES.state + 77">get_state · giftNote: {{ note }}</text>
      </g>
      <g class="tl-gap" :class="shown(step, 5)">
        <text x="535" y="122" text-anchor="middle">the page and the state disagree</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.tl-lanes .tl-lane,
.tl-lanes .tl-head {
  font-size: 9.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.tl-rule {
  stroke: var(--rs-border);
  stroke-dasharray: 2 4;
}

.tl-card,
.tl-click,
.tl-gap {
  opacity: 0.14;
  transition: opacity 0.45s ease;
}

.tl-card.is-shown,
.tl-click.is-shown,
.tl-gap.is-shown {
  opacity: 1;
}

.tl-card rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.tl-card.is-current rect {
  stroke: var(--rs-orange);
}

.tl-card.is-event.is-current rect {
  fill: var(--rs-orange-soft);
}

.tl-card.is-saved rect {
  stroke: var(--rs-green);
}

.tl-card.is-none rect,
.tl-card.is-empty rect {
  stroke-dasharray: 4 3;
}

.tl-card.is-empty.is-shown rect {
  stroke: var(--rs-orange);
}

.tl-lanes .tl-text {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
}

.tl-lanes .tl-saved {
  fill: var(--rs-green);
}

.tl-lanes .tl-tool {
  font-size: 11.5px;
  font-weight: 600;
}

.tl-lanes .tl-code {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.tl-lanes .tl-strong {
  fill: var(--rs-orange-deep);
  font-weight: 600;
}

.tl-click line {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.tl-click circle {
  fill: var(--rs-orange);
}

.tl-lanes .tl-gap text {
  font-size: 10.5px;
  font-weight: 600;
  fill: var(--rs-orange-deep);
}
</style>
