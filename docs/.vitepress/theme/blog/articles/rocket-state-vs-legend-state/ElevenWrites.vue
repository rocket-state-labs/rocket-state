<script setup lang="ts">
/**
 * Eleven writes, three libraries: one wireframe of the todo app per library (the header with its
 * name leaf, the theme badge, the list of rows with a title leaf each, the "left" count), lit
 * where that write made something render or commit, from the capture. A row is lit whole when its
 * body ran, and only its title leaf when only the leaf committed.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { StepResult } from './story.ts';
import type { ElevenWritesData } from './visuals.ts';

const props = defineProps<{ data: ElevenWritesData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const PANEL = { width: 198, gap: 23, top: 34 };
const SLOT = { width: 56, height: 15, gapX: 6, gapY: 5 };
const panelX = (index: number) => index * (PANEL.width + PANEL.gap);
const ROW_IDS = Array.from({ length: 21 }, (_, index) => index + 1);
const slotX = (panel: number, id: number) => panelX(panel) + 12 + ((id - 1) % 3) * (SLOT.width + SLOT.gapX);
const slotY = (id: number) => PANEL.top + 92 + Math.floor((id - 1) / 3) * (SLOT.height + SLOT.gapY);
const LIST_BOTTOM = PANEL.top + 92 + 7 * (SLOT.height + SLOT.gapY) + 2;

/** The step's result for a library, or none on the last step (the summary). */
function resultAt(step: number, library: string): StepResult | undefined {
  return props.data.results.find((row) => row.library === library && row.step === step + 1);
}

/** Which todos exist on the screen at a step: todo 21 after the push, and no todo 10 after the removal. */
function exists(step: number, id: number): boolean {
  if (id === 21) return step >= 6;
  if (id === 10) return step < 7;
  return true;
}

const has = (result: StepResult | undefined, entry: string) => result?.others.includes(entry) === true;
const nameOf = (library: string) => library.replace(/ (\d)/, '\n$1').split('\n');
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 300" role="img" :aria-label="data.alt" class="lg-writes">
      <g v-for="(library, panel) in data.libraries" :key="library">
        <text class="lg-library" :x="panelX(panel)" y="12">{{ nameOf(library)[0] }}</text>
        <text class="lg-version" :x="panelX(panel)" y="25">{{ nameOf(library)[1] }}</text>
        <rect class="lg-frame" :x="panelX(panel)" :y="PANEL.top" :width="PANEL.width" :height="262" rx="10" />

        <!-- The header and its name leaf -->
        <rect class="lg-part" :x="panelX(panel) + 12" :y="PANEL.top + 12" width="174" height="24" rx="6" />
        <text class="lg-label" :x="panelX(panel) + 22" :y="PANEL.top + 28">Hello,</text>
        <rect class="lg-leaf" :class="{ 'is-lit': has(resultAt(step, library), 'commit:Header.name') }" :x="panelX(panel) + 68" :y="PANEL.top + 17" width="64" height="14" rx="4" />
        <!-- The theme badge -->
        <rect class="lg-part" :class="{ 'is-lit': has(resultAt(step, library), 'render:ThemeBadge') }" :x="panelX(panel) + 12" :y="PANEL.top + 44" width="70" height="20" rx="6" />
        <text class="lg-label" :x="panelX(panel) + 22" :y="PANEL.top + 58">theme</text>
        <!-- The list and its rows -->
        <rect class="lg-list" :x="panelX(panel) + 6" :y="PANEL.top + 72" width="186" :height="LIST_BOTTOM - PANEL.top - 66" rx="8" />
        <text class="lg-label" :x="panelX(panel) + 14" :y="PANEL.top + 86">list</text>
        <g v-for="id in ROW_IDS" :key="id" class="lg-slot" :class="{ 'is-gone': !exists(step, id) }">
          <rect
            class="lg-row"
            :class="{ 'is-lit': resultAt(step, library)?.rows.includes(id) === true }"
            :x="slotX(panel, id)"
            :y="slotY(id)"
            :width="SLOT.width"
            :height="SLOT.height"
            rx="4"
          />
          <rect
            class="lg-leaf"
            :class="{ 'is-lit': resultAt(step, library)?.titles.includes(id) === true }"
            :x="slotX(panel, id) + 5"
            :y="slotY(id) + 5"
            width="30"
            height="5"
            rx="2.5"
          />
        </g>
        <!-- The "left" count -->
        <rect class="lg-part" :class="{ 'is-lit': has(resultAt(step, library), 'render:Remaining') }" :x="panelX(panel) + 12" :y="LIST_BOTTOM + 14" width="70" height="20" rx="6" />
        <text class="lg-label" :x="panelX(panel) + 22" :y="LIST_BOTTOM + 28">left</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.lg-frame {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.rv-stage svg .lg-library {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
}

.rv-stage svg .lg-version,
.rv-stage svg .lg-label {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
}

.lg-part,
.lg-row {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.lg-list {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 4;
}

.lg-leaf {
  fill: var(--rs-still);
  transition: fill 0.35s ease;
}

.lg-part.is-lit,
.lg-row.is-lit {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.lg-leaf.is-lit {
  fill: var(--rs-orange);
}

.lg-slot {
  transition: opacity 0.35s ease;
}

.lg-slot.is-gone {
  opacity: 0.08;
}

@media (prefers-reduced-motion: reduce) {
  .lg-part,
  .lg-row,
  .lg-leaf,
  .lg-slot {
    transition: none;
  }
}
</style>
