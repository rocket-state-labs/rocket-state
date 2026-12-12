<script setup lang="ts">
/**
 * The same cart in two files: the Redux Toolkit lines above, the pod lines under them, each line
 * as the example's file has it. A step lights one pair, the reducer, the count or the dispatch,
 * in both panels and joins them in the gutter; the slice's own reducer appears in both.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { CodeLine, SameSliceData } from './visuals.ts';

const props = defineProps<{ data: SameSliceData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const ROW = 24;
const TOOLKIT_TOP = 38;
const PODS_TOP = computed(() => TOOLKIT_TOP + props.data.toolkit.length * ROW + 46);
const height = computed(() => PODS_TOP.value + props.data.pods.length * ROW + 12);

const toolkitY = (index: number) => TOOLKIT_TOP + index * ROW;
const podsY = (index: number) => PODS_TOP.value + index * ROW;

/** The pair a step lights: 1, 2 and 3 light the reducer, the count and the dispatch. */
const pairAt = (step: number) => (step >= 1 && step <= 3 ? step - 1 : -1);

function rowClass(step: number, line: CodeLine, isPods: boolean): Record<string, boolean> {
  return {
    'is-lit': line.pair !== undefined && line.pair === pairAt(step),
    'is-quiet': (step === 0 && isPods) || (pairAt(step) >= 0 && line.pair !== pairAt(step)),
  };
}

/** The gutter line that joins a pair's two rows. */
function joinOf(pair: number): string {
  const top = props.data.toolkit.findIndex((line) => line.pair === pair);
  const bottom = props.data.pods.findIndex((line) => line.pair === pair);
  const x = 6 + pair * 5;
  return `M14 ${toolkitY(top) + ROW / 2}H${x}V${podsY(bottom) + ROW / 2}H14`;
}

const filesOf = (lines: CodeLine[]) => [...new Set(lines.map((line) => line.file))].join(', ');
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg :viewBox="`0 0 640 ${height}`" role="img" :aria-label="data.alt" class="rtk-same">
      <text class="rv-quiet" x="20" y="14">Redux Toolkit</text>
      <text class="rtk-files" x="640" y="14" text-anchor="end">{{ filesOf(data.toolkit) }}</text>
      <rect class="rtk-panel" x="16" :y="TOOLKIT_TOP - 12" width="624" :height="data.toolkit.length * ROW + 16" rx="10" />
      <g v-for="(line, index) in data.toolkit" :key="line.text" class="rtk-row" :class="rowClass(step, line, false)">
        <rect class="rtk-row-back" x="17" :y="toolkitY(index) - 4" width="622" :height="ROW - 2" />
        <text class="rtk-code" x="30" :y="toolkitY(index) + 12">{{ line.text }}</text>
      </g>

      <text class="rv-quiet" x="20" :y="PODS_TOP - 24">Rocket State</text>
      <text class="rtk-files" x="640" :y="PODS_TOP - 24" text-anchor="end">{{ filesOf(data.pods) }}</text>
      <rect class="rtk-panel is-ours" :class="{ 'is-lit': step === 4 }" x="16" :y="PODS_TOP - 12" width="624" :height="data.pods.length * ROW + 16" rx="10" />
      <g v-for="(line, index) in data.pods" :key="line.text" class="rtk-row" :class="rowClass(step, line, true)">
        <rect class="rtk-row-back" x="17" :y="podsY(index) - 4" width="622" :height="ROW - 2" />
        <text class="rtk-code" x="30" :y="podsY(index) + 12">{{ line.text }}</text>
      </g>

      <path v-for="pair in 3" :key="pair" class="rtk-join" :class="{ 'is-lit': pairAt(step) === pair - 1 }" :d="joinOf(pair - 1)" />
    </svg>
  </StepFrame>
</template>

<style scoped>
.rtk-panel {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
  transition: stroke 0.4s ease;
}

.rtk-panel.is-lit {
  stroke: var(--rs-orange);
}

.rv-stage svg .rtk-files {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.rtk-row {
  transition: opacity 0.4s ease;
}

.rtk-row.is-quiet {
  opacity: 0.4;
}

.rtk-row-back {
  fill: transparent;
  transition: fill 0.4s ease;
}

.rtk-row.is-lit .rtk-row-back {
  fill: rgba(246, 130, 31, 0.16);
}

.rv-stage svg .rtk-code {
  font-size: 10px;
  fill: var(--rs-panel-text);
  white-space: pre;
}

.rv-stage svg .rtk-row.is-lit .rtk-code {
  fill: var(--rs-panel-bright);
}

.rtk-join {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-width: 1.2;
  opacity: 0.5;
  transition:
    stroke 0.4s ease,
    opacity 0.4s ease;
}

.rtk-join.is-lit {
  stroke: var(--rs-orange);
  stroke-width: 2;
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .rtk-panel,
  .rtk-row,
  .rtk-row-back,
  .rtk-join {
    transition: none;
  }
}
</style>
