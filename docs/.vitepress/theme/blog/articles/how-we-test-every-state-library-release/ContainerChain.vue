<script setup lang="ts">
/**
 * One release through the engine: the runner's plan, newest first and capped; a baseline built
 * once; a fresh copy of it for the release, with no network; the install, with the release's
 * scripts off; the test, with no network at all and the only step that runs the release; and the
 * exit status, the one thing that comes back. Conceptual: the steps and their networks are those
 * of `container-steps.ts` and `container-arguments.ts`, and the versions are an example.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { LIMITS, SWEEP } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** The plan's example: the replayed Zustand releases, newest first, cut at the adapters' cap. */
const PLAN = [...SWEEP]
  .map((row) => row.version)
  .reverse()
  .slice(0, LIMITS.adapterCap);

const BOXES = [
  { name: 'baseline', note: 'once per run', network: 'outbound', from: 1 },
  { name: 'copy', note: 'a fresh volume', network: 'none', from: 1 },
  { name: 'install', note: 'scripts off', network: 'outbound', from: 2 },
  { name: 'test', note: 'runs the release', network: 'none', from: 3 },
];
const boxX = (index: number) => 150 + index * 124;
const BOX = { y: 40, width: 110, height: 70 };
const OUTCOMES = ['passed', 'failed', 'skipped'];
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 262" role="img" :aria-label="data.alt" class="testing-chain">
      <!-- The runner and its plan -->
      <rect class="tc-runner" x="0" y="20" width="124" height="150" rx="9" />
      <text class="tc-title" x="12" y="40">runner</text>
      <text class="rv-quiet" x="12" y="56">newest first, cap {{ LIMITS.adapterCap }}</text>
      <g v-for="(version, index) in PLAN" :key="version" class="tc-plan" :class="{ 'is-next': index === 0 && step >= 0 }">
        <rect x="10" :y="66 + index * 20" width="104" height="16" rx="4" />
        <text x="18" :y="78 + index * 20">{{ version }}</text>
      </g>

      <VisualWire
        v-for="(box, index) in BOXES"
        :key="`wire-${box.name}`"
        :d="index === 0 ? `M124 ${BOX.y + BOX.height / 2} L${boxX(0)} ${BOX.y + BOX.height / 2}` : `M${boxX(index - 1) + BOX.width} ${BOX.y + BOX.height / 2} L${boxX(index)} ${BOX.y + BOX.height / 2}`"
        :state="step >= box.from ? 'lit' : 'idle'"
        :pulse="step === box.from"
        :beat="step"
      />
      <g v-for="(box, index) in BOXES" :key="box.name" class="tc-box" :class="{ 'is-on': step === box.from, 'is-done': step > box.from, 'is-test': box.name === 'test' }">
        <rect :x="boxX(index)" :y="BOX.y" :width="BOX.width" :height="BOX.height" rx="9" />
        <text class="tc-title" :x="boxX(index) + 12" :y="BOX.y + 24">{{ box.name }}</text>
        <text class="tc-note" :x="boxX(index) + 12" :y="BOX.y + 42">{{ box.note }}</text>
        <g class="tc-network" :class="{ 'is-none': box.network === 'none' }">
          <rect :x="boxX(index) + 8" :y="BOX.y + BOX.height + 10" :width="BOX.width - 16" height="20" rx="10" />
          <text :x="boxX(index) + BOX.width / 2" :y="BOX.y + BOX.height + 24" text-anchor="middle">network: {{ box.network }}</text>
        </g>
      </g>
      <path
        class="tc-lock"
        :class="{ 'is-on': step >= 2 }"
        :d="`M${boxX(2) + 86} ${BOX.y + 22} v-5 a5 5 0 0 1 10 0 v5 M${boxX(2) + 83} ${BOX.y + 22} h16 v12 h-16 z`"
      />

      <!-- Only the exit status comes back -->
      <VisualWire
        :d="`M${boxX(3) + BOX.width / 2} ${BOX.y + BOX.height + 34} C${boxX(3) + BOX.width / 2} 222 300 222 124 222`"
        :state="step >= 4 ? 'lit' : 'idle'"
        :pulse="step === 4"
        :beat="step"
      />
      <text class="tc-exit" :class="{ 'is-on': step >= 4 }" x="360" y="214" text-anchor="middle">exit status</text>
      <g v-for="(outcome, index) in OUTCOMES" :key="outcome" class="tc-outcome" :class="[`is-${outcome}`, { 'is-on': step >= 4 }]">
        <rect :x="index * 42" y="196" width="38" height="20" rx="10" />
        <text :x="index * 42 + 19" y="210" text-anchor="middle">{{ outcome }}</text>
      </g>
      <text class="rv-quiet" x="0" y="240">the volume is deleted after each release</text>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.tc-runner {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.rv-stage svg .tc-title {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .tc-note {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
}

.tc-plan rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border);
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}

.rv-stage svg .tc-plan text {
  font-size: 10px;
  fill: var(--rs-text-muted);
}

.tc-plan.is-next rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .tc-plan.is-next text {
  fill: var(--rs-orange-deep);
}

.tc-box rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}

.tc-box.is-on > rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.tc-box.is-test > rect {
  stroke: var(--rs-orange);
}

.tc-network rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.rv-stage svg .tc-network text {
  font-size: 9px;
  fill: var(--rs-text-muted);
}

.tc-network.is-none rect {
  stroke: var(--rs-text-faint);
  stroke-dasharray: 3 3;
}

.tc-lock {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 1.6;
  transition: stroke 0.3s ease;
}

.tc-lock.is-on {
  stroke: var(--rs-orange);
}

.rv-stage svg .tc-exit {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .tc-exit.is-on {
  fill: var(--rs-orange-deep);
}

.tc-outcome rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}

.rv-stage svg .tc-outcome text {
  font-size: 8.5px;
  fill: var(--rs-text-faint);
}

.tc-outcome.is-on.is-passed rect {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.tc-outcome.is-on.is-failed rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.tc-outcome.is-on.is-skipped rect {
  stroke: var(--rs-text-muted);
}

.rv-stage svg .tc-outcome.is-on text {
  fill: var(--rs-text);
}

@media (prefers-reduced-motion: reduce) {
  .tc-plan rect,
  .tc-box rect,
  .tc-lock,
  .tc-outcome rect {
    transition: none;
  }
}
</style>
