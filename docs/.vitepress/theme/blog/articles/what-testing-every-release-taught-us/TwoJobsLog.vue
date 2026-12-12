<script setup lang="ts">
/**
 * Who talks to whom in the daily check: the job that runs a release's code holds the permissions
 * its log printed (read only) and runs the release in a container with no network; the job that
 * can open issues and pull requests installs nothing and runs no test. Between them travels a
 * results file and nothing else. The permissions are the run's own log lines (`recorded/`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { PERMISSIONS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const PANELS = [
  { job: 'test job' as const, x: 0, title: 'test', detail: 'runs the release', from: 0 },
  { job: 'record job' as const, x: 380, title: 'report', detail: 'installs nothing, runs no test', from: 2 },
];
const WIDTH = 260;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 250" role="img" :aria-label="data.alt" class="lessons-jobs">
      <g v-for="panel in PANELS" :key="panel.job" class="lj-panel" :class="{ 'is-on': step === panel.from || (panel.from === 0 && step === 0) }">
        <rect :x="panel.x" y="0" :width="WIDTH" height="236" rx="10" />
        <text class="lj-title" :x="panel.x + 18" y="30">{{ panel.title }}</text>
        <text class="lj-detail" :x="panel.x + 18" y="48">{{ panel.detail }}</text>
        <text class="rv-quiet" :x="panel.x + 18" y="76">its token, as the log printed it</text>
        <text
          v-for="(line, index) in PERMISSIONS[panel.job]"
          :key="line"
          class="lj-permission"
          :class="{ 'is-write': line.endsWith('write') }"
          :x="panel.x + 18"
          :y="98 + index * 18"
        >
          {{ line }}
        </text>
      </g>
      <g class="lj-container" :class="{ 'is-on': step === 0 }">
        <rect x="140" y="150" width="104" height="70" rx="8" />
        <text x="192" y="176" text-anchor="middle">container</text>
        <text x="192" y="194" text-anchor="middle" class="lj-small">network: none</text>
        <text x="192" y="210" text-anchor="middle" class="lj-small">a release's code</text>
      </g>
      <VisualWire d="M260 118 L380 118" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <g class="lj-file" :class="{ 'is-on': step >= 1 }">
        <rect x="282" y="98" width="76" height="40" rx="6" />
        <text x="320" y="122" text-anchor="middle">results</text>
      </g>
      <g class="lj-outcome" :class="{ 'is-on': step >= 2 }">
        <rect x="398" y="196" width="224" height="26" rx="13" />
        <text x="510" y="213" text-anchor="middle">an issue, or a pull request</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.lj-panel rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition: stroke 0.3s ease;
}

.lj-panel.is-on rect {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.rv-stage svg .lj-title {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .lj-detail {
  font-family: var(--rs-font-body);
  font-size: 12px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .lj-permission {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .lj-permission.is-write {
  fill: var(--rs-orange-deep);
}

.lj-container rect {
  fill: var(--rs-paper);
  stroke: var(--rs-text-faint);
  stroke-dasharray: 4 3;
  transition: stroke 0.3s ease;
}

.lj-container.is-on rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .lj-container text {
  font-size: 10.5px;
  fill: var(--rs-text);
}

.rv-stage svg .lj-container .lj-small {
  font-size: 9px;
  fill: var(--rs-text-faint);
}

.lj-file rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.3s ease;
}

.lj-file.is-on rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .lj-file text {
  font-size: 10.5px;
  fill: var(--rs-text);
}

.lj-outcome {
  opacity: 0.25;
  transition: opacity 0.4s ease;
}

.lj-outcome.is-on {
  opacity: 1;
}

.lj-outcome rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .lj-outcome text {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .lj-panel rect,
  .lj-container rect,
  .lj-file rect,
  .lj-outcome {
    transition: none;
  }
}
</style>
