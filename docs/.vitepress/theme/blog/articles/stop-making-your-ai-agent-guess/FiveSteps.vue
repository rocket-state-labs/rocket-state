<script setup lang="ts">
/**
 * The prompt as a loop: five steps on an orbit, each with the guess it removes; a lock over the
 * first three (no application edits yet) that opens at the patch; and the way back from verify
 * to observe when the fix did not hold. Conceptual: it draws the prompt, not a measurement.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const NODES = [
  { name: 'reproduce', removes: ['a failing test'] },
  { name: 'observe', removes: ['what the app', 'did'] },
  { name: 'hypothesize', removes: ['rival causes', 'ruled out'] },
  { name: 'patch', removes: ['only what the', 'cause needs'] },
  { name: 'verify', removes: ['a result you', 'can check'] },
];
const xOf = (index: number) => 64 + index * 128;
/** The orbit sags a little in its middle, as the home page's do. */
const yOf = (index: number) => 112 + Math.sin((index / (NODES.length - 1)) * Math.PI) * 14;
const orbit = NODES.map((_, index) => `${index === 0 ? 'M' : 'L'}${xOf(index)} ${yOf(index)}`).join(' ');
const lockLeft = xOf(0) - 40;
const lockRight = xOf(2) + 40;
const back = `M${xOf(4)} ${yOf(4) + 88} C${xOf(4)} 286 ${xOf(1)} 286 ${xOf(1)} ${yOf(1) + 90}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" viewBox="0 0 640 312" role="img" :aria-label="data.alt">
        <path class="fs-orbit" :d="orbit" />

        <g class="fs-lock" :class="{ 'is-open': step >= 3 }">
          <rect :x="lockLeft" y="20" :width="lockRight - lockLeft" height="30" rx="15" />
          <g class="fs-lock-shut">
            <path :d="`M${lockLeft + 22} 34v-4a6 6 0 0 1 12 0v4`" />
            <rect :x="lockLeft + 19" y="33" width="18" height="12" rx="3" />
          </g>
          <g class="fs-lock-open">
            <path :d="`M${lockLeft + 22} 34v-4a6 6 0 0 1 12 0v-2`" />
            <rect :x="lockLeft + 19" y="33" width="18" height="12" rx="3" />
          </g>
          <text :x="lockLeft + 46" y="40">no application edits (tests are fine)</text>
        </g>

        <g class="fs-back" :class="{ 'is-lit': step === 4 }">
          <path class="fs-back-line" :d="back" />
          <path class="fs-back-head" :d="`M${xOf(1) - 5} ${yOf(1) + 100} L${xOf(1)} ${yOf(1) + 90} L${xOf(1) + 5} ${yOf(1) + 100}`" />
          <text :x="(xOf(1) + xOf(4)) / 2" y="304" text-anchor="middle">not fixed: observe again. After two failed patches, stop and report.</text>
        </g>

        <g v-for="(node, index) in NODES" :key="node.name" class="fs-node" :class="{ 'is-lit': index <= step, 'is-now': index === step }">
          <circle class="fs-halo" :cx="xOf(index)" :cy="yOf(index)" r="30" />
          <circle class="fs-dot" :cx="xOf(index)" :cy="yOf(index)" r="20" />
          <text class="fs-number" :x="xOf(index)" :y="yOf(index) + 5" text-anchor="middle">{{ index + 1 }}</text>
          <text class="fs-name" :x="xOf(index)" :y="yOf(index) + 44" text-anchor="middle">{{ node.name }}</text>
          <text v-for="(line, lineIndex) in node.removes" :key="line" class="fs-removes" :x="xOf(index)" :y="yOf(index) + 62 + lineIndex * 14" text-anchor="middle">
            {{ line }}
          </text>
        </g>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rc-chart {
  display: block;
  width: 100%;
  height: auto;
  min-width: 560px;
}

.rc-chart text {
  font-family: var(--rs-font-mono);
}

.rc-scroll {
  overflow-x: auto;
}

.rc-source {
  margin: 10px 0 0;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--rs-text-faint);
  text-align: center;
}

.fs-orbit {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-width: 1.5;
  stroke-dasharray: 2 6;
  stroke-linecap: round;
}

.fs-halo {
  fill: var(--rs-orange-soft);
  opacity: 0;
  transition: opacity 0.4s ease;
}

.fs-node.is-now .fs-halo {
  opacity: 1;
}

.fs-dot {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  stroke-width: 2;
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.fs-node.is-lit .fs-dot {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.fs-number {
  font-size: 14px;
  font-weight: 700;
  fill: var(--rs-text-faint);
  transition: fill 0.4s ease;
}

.fs-node.is-lit .fs-number {
  fill: #16181c;
}

.fs-name {
  font-size: 12.5px;
  font-weight: 600;
  fill: var(--rs-text-faint);
  transition: fill 0.4s ease;
}

.fs-node.is-lit .fs-name {
  fill: var(--rs-text);
}

.fs-removes {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
  opacity: 0.5;
  transition: opacity 0.4s ease;
}

.fs-node.is-lit .fs-removes {
  opacity: 1;
}

.fs-lock rect:first-child {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.fs-lock path,
.fs-lock g rect {
  fill: none;
  stroke: var(--rs-text);
  stroke-width: 1.6;
}

.fs-lock text {
  font-size: 11px;
  fill: var(--rs-text);
}

.fs-lock,
.fs-lock-shut,
.fs-lock-open {
  transition: opacity 0.4s ease;
}

.fs-lock-open {
  opacity: 0;
}

.fs-lock.is-open {
  opacity: 0.45;
}

.fs-lock.is-open .fs-lock-shut {
  opacity: 0;
}

.fs-lock.is-open .fs-lock-open {
  opacity: 1;
}

.fs-back-line,
.fs-back-head {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-width: 1.5;
  transition: stroke 0.4s ease;
}

.fs-back-line {
  stroke-dasharray: 5 4;
}

.fs-back text {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
  transition: fill 0.4s ease;
}

.fs-back.is-lit .fs-back-line,
.fs-back.is-lit .fs-back-head {
  stroke: var(--rs-orange);
}

.fs-back.is-lit text {
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .rc-chart * {
    transition: none !important;
  }
}
</style>
