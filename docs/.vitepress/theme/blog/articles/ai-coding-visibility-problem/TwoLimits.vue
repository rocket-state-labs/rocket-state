<script setup lang="ts">
/**
 * Two limits, drawn as a grid: reasoning (sound, unsound) against the facts in front of the agent
 * (enough, not enough). A sound reasoner without enough facts is stuck between two causes; an
 * unsound one with enough facts reaches a wrong conclusion. Conceptual: no data.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LEFT = 150;
const TOP = 64;
const CELL_WIDTH = 236;
const CELL_HEIGHT = 96;
const GAP = 10;

interface Cell {
  row: number;
  column: number;
  lines: string[];
  detail: string;
  /** The step from which it is lit, and how. */
  litFrom?: number;
  tone?: 'orange' | 'ink';
}

const CELLS: Cell[] = [
  { row: 0, column: 0, lines: ['fixed'], detail: 'the facts settle it' },
  { row: 0, column: 1, lines: ['stuck between', 'two causes'], detail: 'more evidence helps', litFrom: 1, tone: 'orange' },
  { row: 1, column: 0, lines: ['wrong conclusion', 'from the right facts'], detail: 'a better model helps', litFrom: 2, tone: 'ink' },
  { row: 1, column: 1, lines: ['both'], detail: 'both help' },
];

const xOf = (column: number) => LEFT + column * (CELL_WIDTH + GAP);
const yOf = (row: number) => TOP + row * (CELL_HEIGHT + GAP);
const HEIGHT = TOP + 2 * CELL_HEIGHT + GAP + 10;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart tl-grid" :viewBox="`0 0 640 ${HEIGHT}`" role="img" :aria-label="data.alt">
        <text class="rc-row-label" :x="LEFT + CELL_WIDTH + GAP / 2" y="16" text-anchor="middle">facts in front of the agent</text>
        <text class="tl-head" :x="xOf(0) + CELL_WIDTH / 2" y="46" text-anchor="middle">enough</text>
        <text class="tl-head" :x="xOf(1) + CELL_WIDTH / 2" y="46" text-anchor="middle">not enough</text>
        <text class="rc-row-label" x="0" :y="TOP - 18">reasoning</text>
        <text class="tl-head" x="0" :y="yOf(0) + CELL_HEIGHT / 2 + 4">sound</text>
        <text class="tl-head" x="0" :y="yOf(1) + CELL_HEIGHT / 2 + 4">unsound</text>
        <g
          v-for="cell in CELLS"
          :key="`${cell.row}-${cell.column}`"
          class="tl-cell"
          :class="[cell.litFrom !== undefined && step >= cell.litFrom ? `is-${cell.tone}` : '', { 'is-quiet': step >= 1 && (cell.litFrom === undefined || step < cell.litFrom) }]"
        >
          <rect :x="xOf(cell.column)" :y="yOf(cell.row)" :width="CELL_WIDTH" :height="CELL_HEIGHT" rx="12" />
          <text
            v-for="(line, index) in cell.lines"
            :key="line"
            class="tl-text"
            :x="xOf(cell.column) + CELL_WIDTH / 2"
            :y="yOf(cell.row) + CELL_HEIGHT / 2 - (cell.lines.length - 1) * 10 + index * 20 - 4"
            text-anchor="middle"
          >
            {{ line }}
          </text>
          <text class="tl-detail" :x="xOf(cell.column) + CELL_WIDTH / 2" :y="yOf(cell.row) + CELL_HEIGHT - 14" text-anchor="middle">{{ cell.detail }}</text>
        </g>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.rc-chart .tl-head {
  font-family: var(--rs-font-body);
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.tl-cell rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.45s ease,
    stroke 0.45s ease;
}

.tl-cell {
  transition: opacity 0.45s ease;
}

.tl-cell.is-quiet {
  opacity: 0.45;
}

.rc-chart .tl-text {
  font-family: var(--rs-font-body);
  font-size: 15px;
  font-weight: 600;
  fill: var(--rs-text);
}

.tl-detail {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.tl-cell.is-orange rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 2;
}

.tl-cell.is-orange .tl-text,
.tl-cell.is-orange .tl-detail {
  fill: var(--rs-orange-deep);
}

.tl-cell.is-ink rect {
  fill: var(--rs-flash-soft);
  stroke: var(--rs-text);
  stroke-width: 2;
}
</style>
