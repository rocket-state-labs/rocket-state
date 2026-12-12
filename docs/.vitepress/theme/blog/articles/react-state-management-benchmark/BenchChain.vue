<script setup lang="ts">
/**
 * How the benchmark is built, as one chain: one table app, a build of it for each library (with
 * where its code came from), one Chrome on one machine taking the builds in turn, a real click and
 * the trace that times it, and the rule that turns two results into a verdict. Conceptual: the
 * versions are the stored run's, and nothing here is a measurement.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { VERSIONS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** Each build, its version as the stored run recorded it, and where its app came from. */
const BUILDS = [
  { label: 'Rocket State', version: VERSIONS['rocket-state'], origin: 'ours' },
  { label: 'Legend-State', version: VERSIONS['@legendapp/state'], origin: 'official' },
  { label: 'Zustand', version: VERSIONS.zustand, origin: 'adapted' },
  { label: 'Jotai', version: VERSIONS.jotai, origin: 'ours' },
  { label: 'Valtio', version: VERSIONS.valtio, origin: 'official' },
  { label: 'MobX', version: VERSIONS.mobx, origin: 'official' },
  { label: 'Redux Toolkit', version: VERSIONS['@reduxjs/toolkit'], origin: 'ours' },
  { label: 'Redux', version: VERSIONS.redux, origin: 'official' },
  { label: 'Recoil', version: VERSIONS.recoil, origin: 'ours' },
];

const BUILD_X = 112;
const BUILD_WIDTH = 216;
const rowY = (index: number) => 20 + index * 30;
const CHROME = { x: 356, y: 96, width: 130, height: 124 };
const RULE = { x: 516, y: 74, width: 124, height: 176 };
/** The three verdicts the rule gives, the last said as whose mean is lower, in two lines. */
const VERDICT_CHIPS = [
  { verdict: 'ahead', lines: ['ahead'], y: 82 },
  { verdict: 'tied', lines: ['tied'], y: 106 },
  { verdict: 'behind', lines: ['another library', 'lower'], y: 130 },
];

const isOn = (step: number, from: number) => step >= from;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 296" role="img" :aria-label="data.alt" class="bench-chain">
      <!-- One app -->
      <g class="bc-box" :class="{ 'is-on': step === 0, 'is-done': step > 0 }">
        <rect x="0" y="118" width="80" height="60" rx="9" />
        <text x="40" y="142" text-anchor="middle" class="bc-title">table</text>
        <text x="40" y="160" text-anchor="middle" class="bc-title">app</text>
      </g>
      <VisualWire
        v-for="(build, index) in BUILDS"
        :key="`in-${build.label}`"
        :d="`M80 148 C96 148 96 ${rowY(index) + 12} ${BUILD_X} ${rowY(index) + 12}`"
        :state="isOn(step, 1) ? 'lit' : 'idle'"
        :pulse="step === 1"
        :beat="step"
        :delay="index * 50"
      />

      <!-- Nine builds -->
      <g v-for="(build, index) in BUILDS" :key="build.label" class="bc-build" :class="{ 'is-on': isOn(step, 1), 'is-ours': build.origin === 'ours' }">
        <rect :x="BUILD_X" :y="rowY(index)" :width="BUILD_WIDTH" height="24" rx="6" />
        <text :x="BUILD_X + 10" :y="rowY(index) + 16" class="bc-name">{{ build.label }}</text>
        <text :x="BUILD_X + 96" :y="rowY(index) + 16" class="bc-version">{{ build.version }}</text>
        <text :x="BUILD_X + BUILD_WIDTH - 8" :y="rowY(index) + 16" text-anchor="end" class="bc-origin">{{ build.origin }}</text>
        <VisualWire
          :d="`M${BUILD_X + BUILD_WIDTH} ${rowY(index) + 12} C${CHROME.x - 6} ${rowY(index) + 12} ${BUILD_X + BUILD_WIDTH + 6} 158 ${CHROME.x} 158`"
          :state="isOn(step, 2) ? 'lit' : 'idle'"
          :pulse="step === 2"
          :beat="step"
          :delay="index * 160"
        />
      </g>

      <!-- One Chrome, a click, a trace -->
      <g class="bc-box" :class="{ 'is-on': step === 2 || step === 3, 'is-done': step > 3 }">
        <rect :x="CHROME.x" :y="CHROME.y" :width="CHROME.width" :height="CHROME.height" rx="9" />
        <line :x1="CHROME.x" :x2="CHROME.x + CHROME.width" :y1="CHROME.y + 22" :y2="CHROME.y + 22" class="bc-rule" />
        <circle v-for="dot in 3" :key="dot" :cx="CHROME.x + 6 + dot * 9" :cy="CHROME.y + 11" r="2.6" class="bc-dot" />
        <text :x="CHROME.x + CHROME.width / 2" :y="CHROME.y + 44" text-anchor="middle" class="bc-title">Chrome</text>
        <text :x="CHROME.x + CHROME.width / 2" :y="CHROME.y + 60" text-anchor="middle" class="bc-small">a visible window</text>
      </g>
      <g class="bc-click" :class="{ 'is-on': isOn(step, 3) }">
        <path :d="`M${CHROME.x + 26} ${CHROME.y + 74} l0 18 l5 -5 l4 8 l3 -1.5 l-4 -8 l7 0 z`" />
        <text :x="CHROME.x + 48" :y="CHROME.y + 88" class="bc-small">a real click</text>
        <rect
          v-for="cell in 12"
          :key="cell"
          class="bc-trace"
          :x="CHROME.x + 12 + (cell - 1) * 9.5"
          :y="CHROME.y + 100"
          width="7.5"
          height="10"
          rx="1.5"
          :style="{ transitionDelay: step === 3 ? `${cell * 60}ms` : '0ms' }"
        />
      </g>
      <text :x="CHROME.x + CHROME.width / 2" :y="CHROME.y + CHROME.height + 18" text-anchor="middle" class="rv-quiet">one machine, in turns</text>
      <VisualWire
        :d="`M${CHROME.x + CHROME.width} 158 L${RULE.x} 158`"
        :state="isOn(step, 4) ? 'lit' : 'idle'"
        :pulse="step === 4"
        :beat="step"
      />

      <!-- A fixed rule -->
      <g class="bc-box" :class="{ 'is-on': step === 4 }">
        <rect :x="RULE.x" :y="RULE.y" :width="RULE.width" :height="RULE.height" rx="9" />
        <text :x="RULE.x + RULE.width / 2" :y="RULE.y + 24" text-anchor="middle" class="bc-title">verdict rule</text>
        <text :x="RULE.x + RULE.width / 2" :y="RULE.y + 42" text-anchor="middle" class="bc-small">within 1%: a tie</text>
        <text :x="RULE.x + RULE.width / 2" :y="RULE.y + 56" text-anchor="middle" class="bc-small">intervals overlap:</text>
        <text :x="RULE.x + RULE.width / 2" :y="RULE.y + 68" text-anchor="middle" class="bc-small">within noise</text>
        <g v-for="chip in VERDICT_CHIPS" :key="chip.verdict" class="bc-verdict" :class="`is-${chip.verdict}`">
          <rect :x="RULE.x + 9" :y="RULE.y + chip.y" :width="RULE.width - 18" :height="chip.lines.length * 12 + 8" rx="10" />
          <text
            v-for="(line, index) in chip.lines"
            :key="line"
            :x="RULE.x + RULE.width / 2"
            :y="RULE.y + chip.y + 14 + index * 12"
            text-anchor="middle"
          >
            {{ line }}
          </text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.bc-box rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.3s ease,
    fill 0.3s ease;
}

.bc-box.is-on rect {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
  fill: var(--rs-orange-soft);
}

.bc-box.is-done rect {
  stroke: var(--rs-text-faint);
}

.bc-rule {
  stroke: var(--rs-border-strong);
}

.bc-dot {
  fill: var(--rs-border-strong);
}

.rv-stage svg .bc-title {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .bc-small {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
}

.bc-build {
  opacity: 0.42;
  transition: opacity 0.4s ease;
}

.bc-build.is-on {
  opacity: 1;
}

.bc-build rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.rv-stage svg .bc-name {
  font-family: var(--rs-font-body);
  font-size: 12px;
  fill: var(--rs-text);
}

.rv-stage svg .bc-version {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .bc-origin {
  font-size: 9px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .bc-build.is-ours.is-on .bc-origin {
  fill: var(--rs-orange-deep);
}

.bc-click path {
  fill: var(--rs-text-faint);
  transition: fill 0.3s ease;
}

.bc-click.is-on path {
  fill: var(--rs-orange);
}

.bc-trace {
  fill: var(--rs-border);
  transition: fill 0.25s ease;
}

.bc-click.is-on .bc-trace {
  fill: var(--rs-orange);
}

.bc-verdict rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.rv-stage svg .bc-verdict text {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.bc-box.is-on .bc-verdict.is-ahead rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.bc-box.is-on .bc-verdict.is-tied rect {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.bc-box.is-on .bc-verdict.is-behind rect {
  stroke: var(--rs-text-muted);
}

.rv-stage svg .bc-box.is-on .bc-verdict text {
  fill: var(--rs-text);
}

@media (prefers-reduced-motion: reduce) {
  .bc-box rect,
  .bc-build,
  .bc-click path,
  .bc-trace {
    transition: none !important;
  }
}
</style>
