<script setup lang="ts">
/**
 * The article's prompt as a panel: its six steps, lit as the story reads them, and the three
 * observations step 3 asks for drawn out beside it. Every row is in place from the first frame;
 * a step only lights it.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** Each row: its title, a few words, its glyph, and the frame of the story that reads it. */
const ROWS = [
  { title: 'Reproduce', detail: 'the steps, what you saw', glyph: 'M4 10a6 6 0 1 0 2-4.5M4 3v3h3', readAt: 0 },
  { title: 'Rival causes', detail: 'three or more, each testable', glyph: 'M10 16V9M10 9L5 4M10 9l5-5M3 4h4M13 4h4', readAt: 0 },
  { title: 'Evidence first', detail: 'no edit yet', glyph: 'M8.5 8.5m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12.2 12.2L17 17', readAt: 1 },
  { title: 'Rule out', detail: 'what the evidence excludes', glyph: 'M5 5l10 10M15 5L5 15', readAt: 2 },
  { title: 'Smallest change', detail: 'only what is left', glyph: 'M4 16l2-6 8-8 4 4-8 8zM12 4l4 4', readAt: 2 },
  { title: 'Verify', detail: 'same observations, a test', glyph: 'M4 10.5l4 4 8-9', readAt: 3 },
];
const READS = ['dispatched', 'store after', 'component received'];
const rowY = (index: number) => 14 + index * 38;

function rowClass(step: number, readAt: number): Record<string, boolean> {
  return { 'is-read': step >= readAt, 'is-current': step === readAt };
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="ps-prompt" viewBox="0 0 640 262" role="img" :aria-label="data.alt">
      <g v-for="(row, index) in ROWS" :key="row.title" class="ps-row" :class="rowClass(step, row.readAt)">
        <rect class="ps-row-box" x="0" :y="rowY(index)" width="384" height="32" rx="8" />
        <text class="ps-number" x="16" :y="rowY(index) + 21">{{ index + 1 }}</text>
        <g :transform="`translate(36 ${rowY(index) + 6})`">
          <path class="ps-glyph" :d="row.glyph" />
        </g>
        <text class="ps-title" x="66" :y="rowY(index) + 21">{{ row.title }}</text>
        <text class="ps-detail" x="190" :y="rowY(index) + 20.5">{{ row.detail }}</text>
      </g>

      <!-- What step 3 asks for, drawn out -->
      <g class="ps-reads" :class="{ 'is-shown': step >= 1, 'is-current': step === 1 }">
        <path class="ps-lead" :d="`M384 ${rowY(2) + 16} H420`" />
        <rect class="ps-panel" x="420" :y="rowY(2) - 40" width="218" height="112" rx="10" />
        <text class="ps-panel-title" x="436" :y="rowY(2) - 18">observed, before any edit</text>
        <g v-for="(read, index) in READS" :key="read">
          <circle class="ps-dot" cx="442" :cy="rowY(2) + 4 + index * 22" r="3.5" />
          <text class="ps-read" x="454" :y="rowY(2) + 8 + index * 22">{{ read }}</text>
        </g>
      </g>

      <!-- After two failed attempts -->
      <g class="ps-stop" :class="{ 'is-shown': step === 3 }">
        <rect x="420" :y="rowY(5) - 4" width="218" height="40" rx="10" />
        <text x="436" :y="rowY(5) + 12">two failed attempts:</text>
        <text x="436" :y="rowY(5) + 27">stop, and summarise</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.ps-row {
  opacity: 0.35;
  transition: opacity 0.4s ease;
}

.ps-row.is-read {
  opacity: 1;
}

.ps-row-box {
  fill: var(--rs-paper);
  stroke: var(--rs-border);
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.ps-row.is-current .ps-row-box {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.ps-prompt .ps-number {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 700;
  fill: var(--rs-orange);
}

.ps-glyph {
  fill: none;
  stroke: var(--rs-text-muted);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: stroke 0.35s ease;
}

.ps-row.is-current .ps-glyph {
  stroke: var(--rs-orange-deep);
}

.ps-prompt .ps-title {
  font-family: var(--rs-font-display);
  font-size: 13.5px;
  font-weight: 600;
}

.ps-prompt .ps-detail {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.ps-reads,
.ps-stop {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.ps-reads.is-shown {
  opacity: 0.55;
}

.ps-reads.is-current,
.ps-stop.is-shown {
  opacity: 1;
}

.ps-lead {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.4;
}

.ps-panel {
  fill: var(--rs-paper);
  stroke: var(--rs-orange);
  stroke-width: 1.3;
}

.ps-prompt .ps-panel-title,
.ps-stop text {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-orange-deep);
}

.ps-dot {
  fill: var(--rs-orange);
}

.ps-prompt .ps-read {
  font-size: 12px;
}

.ps-stop rect {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 4;
}
</style>
