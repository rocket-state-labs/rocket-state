<script setup lang="ts">
/**
 * Before and after the fix, side by side: the click, the handlers that call `placeOrder` (two,
 * then one), the events the store reported, and the test's result. Every count is the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { FIXED_WRITES, ORDERS, WRITES } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const COLUMN_WIDTH = 300;
const COLUMNS = [
  { x: 0, title: 'Before', handlers: ['onSubmit', 'onClick'], events: WRITES.length, test: `fails: ${ORDERS.length} !== 1`, isPass: false },
  { x: 340, title: 'After', handlers: ['onSubmit'], events: FIXED_WRITES.length, test: 'passes', isPass: true },
];
const BUTTON = { y: 40, height: 30 };
const PLACE_Y = 146;
const EVENTS_Y = 196;

/** Where each handler's arrow leaves the button, and where its name is written beside it. */
function handlersOf(column: (typeof COLUMNS)[number]): Array<{ name: string; from: number; labelX: number; anchor: 'start' | 'end' }> {
  const middle = column.x + COLUMN_WIDTH / 2;
  if (column.handlers.length === 1) return [{ name: column.handlers[0], from: middle, labelX: middle + 10, anchor: 'start' }];
  return column.handlers.map((name, index) => {
    const side = index === 0 ? -1 : 1;
    return { name, from: middle + side * 40, labelX: middle + side * 75, anchor: index === 0 ? 'end' : 'start' };
  });
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" viewBox="0 0 640 282" role="img" :aria-label="data.alt">
        <g
          v-for="(column, index) in COLUMNS"
          :key="column.title"
          class="oh-column"
          :class="{ 'is-waiting': (index === 1 && step < 1) || (index === 0 && step === 1) }"
        >
          <text class="rc-row-label" :x="column.x" y="18">{{ column.title }}</text>
          <rect class="oh-button" :x="column.x + COLUMN_WIDTH / 2 - 64" :y="BUTTON.y" width="128" :height="BUTTON.height" rx="8" />
          <text class="oh-button-text" :x="column.x + COLUMN_WIDTH / 2" :y="BUTTON.y + 20" text-anchor="middle">Place order</text>
          <g v-for="handler in handlersOf(column)" :key="handler.name">
            <path class="oh-arrow" :d="`M${handler.from} ${BUTTON.y + BUTTON.height} L${column.x + COLUMN_WIDTH / 2} ${PLACE_Y - 16}`" />
            <text class="oh-handler" :x="handler.labelX" y="102" :text-anchor="handler.anchor">{{ handler.name }}</text>
          </g>
          <rect class="oh-place" :x="column.x + COLUMN_WIDTH / 2 - 60" :y="PLACE_Y - 16" width="120" height="28" rx="14" />
          <text class="oh-place-text" :x="column.x + COLUMN_WIDTH / 2" :y="PLACE_Y + 2" text-anchor="middle">placeOrder()</text>
          <g v-for="event in column.events" :key="event">
            <circle
              class="oh-event"
              :class="{ 'is-orange': !column.isPass }"
              :cx="column.x + COLUMN_WIDTH / 2 + (event - (column.events + 1) / 2) * 34"
              :cy="EVENTS_Y"
              r="11"
            />
          </g>
          <text class="oh-events" :x="column.x + COLUMN_WIDTH / 2" :y="EVENTS_Y + 32" text-anchor="middle">
            {{ column.events }} order/placed {{ column.events === 1 ? 'event' : 'events' }}
          </text>
          <g class="rc-pill" :class="column.isPass ? 'is-right' : 'is-wrong'">
            <rect :x="column.x + COLUMN_WIDTH / 2 - 80" y="246" width="160" height="26" rx="13" />
            <text :x="column.x + COLUMN_WIDTH / 2" y="263" text-anchor="middle">test {{ column.test }}</text>
          </g>
        </g>
        <line class="oh-divider" x1="320" x2="320" y1="10" y2="276" />
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.oh-column {
  transition: opacity 0.45s ease;
}

.oh-column.is-waiting {
  opacity: 0.25;
}

.oh-button {
  fill: var(--rs-text);
}

.oh-button-text {
  font-size: 12px;
  font-weight: 600;
  fill: var(--rs-paper);
}

.oh-arrow {
  fill: none;
  stroke: var(--rs-text-muted);
  stroke-width: 1.6;
  stroke-dasharray: 4 3;
}

.oh-handler {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.oh-place {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.oh-place-text {
  font-size: 11.5px;
  fill: var(--rs-text);
}

.oh-event {
  fill: var(--rs-text);
}

.oh-event.is-orange {
  fill: var(--rs-orange);
}

.oh-events {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.oh-divider {
  stroke: var(--rs-border);
}
</style>
