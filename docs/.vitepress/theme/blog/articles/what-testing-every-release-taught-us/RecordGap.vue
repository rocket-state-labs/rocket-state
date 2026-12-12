<script setup lang="ts">
/**
 * The record around two gaps: the releases either side of what was left out, as cells in the
 * engine's order of versions, the recorded ones filled and the ones left out hatched, each gap
 * with the reason the source gives for it. Read from the record and the table of supported
 * versions (`read-record.mjs`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { GAPS, LEFT_OUT } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const STRIPS = [
  { line: 'valtio', name: 'Valtio', top: 26, note: 'its ES module build cannot load in Node', from: 1 },
  { line: 'tanstack-query', name: 'TanStack Query', top: 150, note: 'published without its build', from: 2 },
];
const CELL = { width: 66, height: 34, gap: 6, left: 0 };
const cellX = (index: number) => CELL.left + index * (CELL.width + CELL.gap);

/** The middle of a strip's gap, where its tag points. */
function gapMiddle(line: string): number {
  const cells = GAPS[line];
  const indexes = cells.map((cell, index) => (cell.isRecorded ? -1 : index)).filter((index) => index >= 0);
  return (cellX(indexes[0]) + cellX(indexes[indexes.length - 1]) + CELL.width) / 2;
}

/** The reason the source gives, to its first colon: what a reader needs beside the gap. */
const reasonOf = (line: string) => LEFT_OUT.find((entry) => entry.line === line && entry.version === GAPS[line].find((cell) => !cell.isRecorded)?.version)?.reason ?? '';
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 262" role="img" :aria-label="data.alt" class="lessons-gap">
      <defs>
        <pattern id="lessons-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" class="lg-hatch-line" />
        </pattern>
      </defs>
      <g v-for="strip in STRIPS" :key="strip.line">
        <text class="lg-name" x="0" :y="strip.top">{{ strip.name }}</text>
        <g
          v-for="(cell, index) in GAPS[strip.line]"
          :key="cell.version"
          class="lg-cell"
          :class="{ 'is-recorded': cell.isRecorded, 'is-left-out': !cell.isRecorded, 'is-filled': step >= 0 }"
          :style="{ transitionDelay: `${index * 90}ms` }"
        >
          <rect :x="cellX(index)" :y="strip.top + 12" :width="CELL.width" :height="CELL.height" rx="6" />
          <rect v-if="!cell.isRecorded" class="lg-hatch" :x="cellX(index)" :y="strip.top + 12" :width="CELL.width" :height="CELL.height" rx="6" />
          <text :x="cellX(index) + CELL.width / 2" :y="strip.top + 34" text-anchor="middle">{{ cell.version }}</text>
        </g>
        <g class="lg-tag" :class="{ 'is-shown': step >= strip.from }">
          <line :x1="gapMiddle(strip.line)" :x2="gapMiddle(strip.line)" :y1="strip.top + 50" :y2="strip.top + 64" />
          <text class="lg-tag-title" :x="Math.min(gapMiddle(strip.line), 560) - 60" :y="strip.top + 80">{{ strip.note }}</text>
          <text class="lg-tag-reason" :x="Math.min(gapMiddle(strip.line), 560) - 60" :y="strip.top + 96">{{ reasonOf(strip.line).split(/[:,]/)[0] }}</text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .lg-name {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.lg-cell rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}

.lg-cell.is-recorded.is-filled rect {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.lg-cell.is-left-out rect {
  stroke: var(--rs-orange);
  stroke-dasharray: 3 3;
}

.lg-hatch {
  fill: url(#lessons-hatch);
}

.lg-hatch-line {
  stroke: var(--rs-orange);
  stroke-opacity: 0.35;
  stroke-width: 2;
}

.rv-stage svg .lg-cell text {
  font-size: 10.5px;
  fill: var(--rs-text);
}

.rv-stage svg .lg-cell.is-left-out text {
  fill: var(--rs-orange-deep);
}

.lg-tag {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.lg-tag.is-shown {
  opacity: 1;
}

.lg-tag line {
  stroke: var(--rs-orange);
  stroke-width: 1.4;
}

.rv-stage svg .lg-tag-title {
  font-size: 11px;
  fill: var(--rs-orange-deep);
}

.rv-stage svg .lg-tag-reason {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .lg-cell rect,
  .lg-tag {
    transition: none !important;
  }
}
</style>
