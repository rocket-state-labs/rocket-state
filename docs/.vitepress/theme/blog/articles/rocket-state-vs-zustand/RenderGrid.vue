<script setup lang="ts">
/**
 * Who rendered, at a glance: the five writes as rows, the five components as columns, once for
 * each cart (Zustand with selectors, Zustand with a bare hook, pods). A cell is filled when that
 * component ran after that write, from the capture. The writes play top to bottom.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import { COMPONENTS, VARIANT_NAMES, type Variant } from './story.ts';
import type { RenderGridData } from './visuals.ts';

const props = defineProps<{ data: RenderGridData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const VARIANTS: Variant[] = ['A', 'B', 'C'];
const LABELS_WIDTH = 172;
const PANEL_WIDTH = 146;
const CELL = 27;
const TOP = 106;
const panelX = (index: number) => LABELS_WIDTH + index * (PANEL_WIDTH + 9);
const cellX = (panel: number, column: number) => panelX(panel) + 4 + column * CELL + CELL / 2;
const rowY = (row: number) => TOP + row * 32;

function ran(variant: Variant, write: string, name: (typeof COMPONENTS)[number]): boolean {
  return props.data.rows.some((row) => row.variant === variant && row.write === write && row.ran.includes(name));
}

/** A long write is set on two lines, before its bracket. */
function linesOf(write: string): string[] {
  const bracket = write.indexOf(' (');
  return bracket < 0 ? [write] : [write.slice(0, bracket), write.slice(bracket + 1)];
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 270" role="img" :aria-label="data.alt" class="zs-grid">
      <g v-for="(variant, panel) in VARIANTS" :key="variant">
        <rect class="zs-panel" :class="{ 'is-ours': variant === 'C' }" :x="panelX(panel)" y="0" :width="PANEL_WIDTH" height="266" rx="10" />
        <text class="zs-panel-title" :x="panelX(panel) + 10" y="20">{{ variant }}. {{ VARIANT_NAMES[variant] }}</text>
        <text
          v-for="(name, column) in COMPONENTS"
          :key="name"
          class="zs-column"
          :transform="`translate(${cellX(panel, column) - 3} ${TOP - 20}) rotate(-70)`"
        >
          {{ name }}
        </text>
      </g>

      <g v-for="(write, row) in data.writes" :key="write" class="zs-row" :class="{ 'is-current': row === step, 'is-ahead': row > step }">
        <text v-for="(line, lineIndex) in linesOf(write)" :key="lineIndex" class="zs-write" :x="0" :y="rowY(row) + 4 + (lineIndex - (linesOf(write).length - 1) / 2) * 13">{{ line }}</text>
        <template v-for="(variant, panel) in VARIANTS" :key="variant">
          <circle
            v-for="(name, column) in COMPONENTS"
            :key="name"
            class="zs-cell"
            :class="{ 'is-ran': row <= step && ran(variant, write, name) }"
            :cx="cellX(panel, column)"
            :cy="rowY(row)"
            r="8"
          />
        </template>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.zs-panel {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.zs-panel.is-ours {
  stroke: rgba(246, 130, 31, 0.35);
}

.rv-stage svg .zs-panel-title {
  font-size: 9px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  fill: var(--rs-text-muted);
}

.rv-stage svg .zs-column {
  font-size: 8.5px;
  fill: var(--rs-text-faint);
}

.zs-row {
  transition: opacity 0.4s ease;
}

.zs-row.is-ahead {
  opacity: 0.35;
}

.rv-stage svg .zs-write {
  font-size: 11px;
  fill: var(--rs-text-muted);
  transition: fill 0.4s ease;
}

.rv-stage svg .zs-row.is-current .zs-write {
  fill: var(--rs-orange-deep);
}

.zs-cell {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.zs-cell.is-ran {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

@media (prefers-reduced-motion: reduce) {
  .zs-row,
  .zs-cell,
  .rv-stage svg .zs-write {
    transition: none;
  }
}
</style>
