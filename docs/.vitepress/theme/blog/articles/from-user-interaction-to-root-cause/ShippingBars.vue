<script setup lang="ts">
/**
 * Bars of the shipping the page showed, one per run, on one axis of milliseconds after the first
 * click: grey before a quote, green while it is for the cart's items, orange while it is not. Used
 * by the article's two comparisons (`FlipBars`, `FixBars`), which say which rows a step shows.
 */
import { axisOf, RIGHT, WIDTH, type Segment } from './chart.ts';

export interface BarRow {
  name: string;
  detail: string;
  segments: Segment[];
  total: string;
  totalIsWrong: boolean;
  /** A chip under the row's name: a test's result. */
  chip?: { text: string; isPass: boolean };
  /** A moment marked on the bar: an answer that arrived and was not shown. */
  mark?: { at: number; text: string };
}

const props = defineProps<{
  rows: BarRow[];
  to: number;
  alt: string;
  /** How many rows are drawn in full, from the top; the others wait, faint. */
  shown: number;
  /** The wrong stretches drawn out, the rest quieter. */
  isFocus: boolean;
  /** The rows whose chip is shown. */
  chips: number;
}>();

const LEFT = 150;
const ROW_GAP = 104;
const FIRST_ROW = 44;
const axis = axisOf(LEFT, props.to);
const height = FIRST_ROW + ROW_GAP * (props.rows.length - 1) + 74;
const rowY = (index: number) => FIRST_ROW + index * ROW_GAP;
</script>

<template>
  <svg class="rc-chart" :viewBox="`0 0 ${WIDTH} ${height}`" role="img" :aria-label="alt">
    <line v-for="tick in axis.ticks" :key="`grid-${tick.x}`" class="rc-grid" :x1="tick.x" :x2="tick.x" y1="10" :y2="height - 26" />
    <g
      v-for="(row, rowIndex) in rows"
      :key="row.name"
      class="sb-row rc-fade"
      :class="{ 'is-shown': rowIndex < shown, 'is-waiting': rowIndex >= shown }"
    >
      <text class="rc-lane-name" x="0" :y="rowY(rowIndex) - 4">{{ row.name }}</text>
      <text class="rc-lane-detail" x="0" :y="rowY(rowIndex) + 11">{{ row.detail }}</text>
      <g
        v-for="(segment, index) in row.segments"
        :key="index"
        class="rc-segment"
        :class="[`is-${segment.state}`, { 'is-quiet': isFocus && segment.state !== 'wrong', 'is-focus': isFocus && segment.state === 'wrong' }]"
        :style="{ transitionDelay: `${index * 180}ms` }"
      >
        <rect :x="axis.xOf(segment.from) + 1" :y="rowY(rowIndex) - 14" :width="Math.max(2, axis.xOf(segment.to) - axis.xOf(segment.from) - 2)" height="28" rx="6" />
        <text :x="(axis.xOf(segment.from) + axis.xOf(segment.to)) / 2" :y="rowY(rowIndex) + 4" text-anchor="middle">{{ segment.text }}</text>
      </g>
      <g v-if="row.mark" class="sb-mark">
        <path :d="`M${axis.xOf(row.mark.at)} ${rowY(rowIndex) - 22} l5 -6 h-10 z`" />
        <text class="rc-note" :x="axis.xOf(row.mark.at) - 8" :y="rowY(rowIndex) - 25" text-anchor="end">{{ row.mark.text }}</text>
      </g>
      <g class="rc-pill" :class="{ 'is-wrong': row.totalIsWrong, 'is-right': !row.totalIsWrong }">
        <rect :x="RIGHT - 84" :y="rowY(rowIndex) + 22" width="84" height="22" rx="11" />
        <text :x="RIGHT - 42" :y="rowY(rowIndex) + 37" text-anchor="middle">total {{ row.total }}</text>
      </g>
      <g v-if="row.chip" class="rc-pill rc-fade" :class="[row.chip.isPass ? 'is-right' : 'is-wrong', { 'is-shown': rowIndex < chips }]">
        <rect x="0" :y="rowY(rowIndex) + 22" :width="row.chip.text.length * 6.7 + 20" height="22" rx="11" />
        <text :x="10" :y="rowY(rowIndex) + 37">{{ row.chip.text }}</text>
      </g>
    </g>
    <text v-for="tick in axis.ticks" :key="`tick-${tick.x}`" class="rc-tick-label" :x="tick.x" :y="height - 8" :text-anchor="tick.anchor">
      {{ tick.label }}
    </text>
  </svg>
</template>

<style scoped src="./chart.css"></style>

<style scoped>
.sb-row.is-waiting {
  opacity: 0.22;
}

.rc-segment {
  transition: opacity 0.4s ease;
}

.rc-segment.is-quiet {
  opacity: 0.45;
}

.rc-segment.is-focus rect {
  stroke-width: 2.4;
}

.sb-mark path {
  fill: var(--rs-text-muted);
}
</style>
