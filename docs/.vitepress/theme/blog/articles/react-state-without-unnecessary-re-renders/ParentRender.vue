<script setup lang="ts">
/**
 * A parent render, before and after a memo boundary: the leaf setup's tree twice, the shell
 * re-rendering for a piece of state nothing reads. At the left everything under it runs (its three
 * children, every row function, every leaf); at the right React.memo on its children stops it at
 * the line. The counts are the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { ParentData } from './visuals.ts';

const props = defineProps<{ data: ParentData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const PANELS = [
  { x: 0, title: 'no boundary', isMemo: false },
  { x: 330, title: 'React.memo on the shell’s children', isMemo: true },
];
const ROWS = Array.from({ length: 20 }, (_, index) => index);

const totalOf = (isMemo: boolean) => (isMemo ? props.data.withMemo.total : props.data.without.total);
/** Below the shell, a panel runs at its own step: the left at 1, the right never with memo. */
const isRunning = (step: number, isMemo: boolean) => !isMemo && step >= 1 && totalOf(false) > 0;
/** The shell runs at the first step in both, then in the panel each step is about. */
function shellRuns(step: number, isMemo: boolean): boolean {
  if (step === 0) return true;
  return step === 1 ? !isMemo : isMemo;
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 262" role="img" :aria-label="data.alt" class="rr-parent">
      <g v-for="panel in PANELS" :key="panel.title" :transform="`translate(${panel.x} 0)`" class="rr-panel" :class="{ 'is-quiet': step > 0 && !shellRuns(step, panel.isMemo) }">
        <text class="rv-quiet" x="0" y="12">{{ panel.title }}</text>
        <rect class="rr-node" :class="{ 'is-ran': shellRuns(step, panel.isMemo) }" x="105" y="24" width="100" height="28" rx="7" />
        <text class="rr-name" x="155" y="42" text-anchor="middle">Shell</text>
        <text v-if="!panel.isMemo" class="rr-why" x="215" y="42">useState nobody reads</text>
        <line v-if="panel.isMemo" class="rr-boundary rv-fade" :class="{ 'is-hidden': step < 2 }" x1="10" x2="300" y1="64" y2="64" />
        <text v-if="panel.isMemo" class="rv-note rv-fade" :class="{ 'is-hidden': step < 2 }" x="300" y="78" text-anchor="end">React.memo</text>
        <g v-for="(child, index) in ['Header', 'TodoList', 'ThemeBadge']" :key="child">
          <rect class="rr-node" :class="{ 'is-ran': isRunning(step, panel.isMemo) }" :x="10 + index * 100" y="86" width="90" height="26" rx="7" />
          <text class="rr-name" :x="55 + index * 100" y="103" text-anchor="middle">{{ child }}</text>
        </g>
        <g v-for="row in ROWS" :key="row">
          <rect class="rr-row" :class="{ 'is-ran': isRunning(step, panel.isMemo) }" :x="10 + (row % 10) * 29" :y="126 + Math.floor(row / 10) * 34" width="25" height="26" rx="5" />
          <circle class="rr-leaf" :class="{ 'is-ran': isRunning(step, panel.isMemo) }" :cx="17 + (row % 10) * 29" :cy="139 + Math.floor(row / 10) * 34" r="3.5" />
          <circle class="rr-leaf" :class="{ 'is-ran': isRunning(step, panel.isMemo) }" :cx="27 + (row % 10) * 29" :cy="139 + Math.floor(row / 10) * 34" r="3.5" />
        </g>
        <text class="rr-total rv-fade" :class="{ 'is-hidden': panel.isMemo ? step < 2 : step < 1 }" x="10" y="232">{{ totalOf(panel.isMemo) }}</text>
        <text class="rr-total-word rv-fade" :class="{ 'is-hidden': panel.isMemo ? step < 2 : step < 1 }" x="52" y="232">ran below the shell</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rr-panel {
  transition: opacity 0.4s ease;
}

.rr-panel.is-quiet {
  opacity: 0.4;
}

.rr-node,
.rr-row {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.rr-node.is-ran,
.rr-row.is-ran {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rr-leaf {
  fill: var(--rs-still);
  transition: fill 0.4s ease;
}

.rr-leaf.is-ran {
  fill: var(--rs-orange);
}

.rv-stage svg .rr-name {
  font-size: 10.5px;
}

.rv-stage svg .rr-why {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
}

.rr-boundary {
  stroke: var(--rs-orange);
  stroke-width: 2;
  stroke-dasharray: 6 4;
}

.rv-stage svg .rr-total {
  font-family: var(--rs-font-display);
  font-size: 26px;
  font-weight: 600;
}

.rv-stage svg .rr-total-word {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .rr-panel,
  .rr-node,
  .rr-row,
  .rr-leaf {
    transition: none;
  }
}
</style>
