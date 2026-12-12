<script setup lang="ts">
/**
 * The conditions a deployed version would have to meet, as five gates on an orbit, each closing
 * in turn; the first three carry what exists today, in development. A banner says what the
 * drawing is: a direction, not a product. Conceptual: no data.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const GATES = [
  { name: ['opt-in'], today: ['today: off until', 'you turn it on'] },
  { name: ['redaction', 'in the app'], today: ['today: by key name,', 'such as password'] },
  { name: ['a list of what', 'may be reported'], today: ['today: the labels', 'you name'] },
  { name: ['read-only'], today: [] },
  { name: ['the model', 'is a reader'], today: [] },
];
const xOf = (index: number) => 64 + index * 128;
const yOf = (index: number) => 112 + Math.sin((index / (GATES.length - 1)) * Math.PI) * 12;
const orbit = `M8 ${yOf(0) + 6} Q320 ${yOf(2) + 40} 632 ${yOf(4) + 6}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" viewBox="0 0 640 262" role="img" :aria-label="data.alt">
        <rect class="fg-banner" x="1" y="4" width="638" height="32" rx="16" />
        <text class="fg-banner-text" x="320" y="25" text-anchor="middle">A direction. Not built, not released.</text>
        <path class="fg-orbit" :d="orbit" />
        <g v-for="(gate, index) in GATES" :key="gate.name.join(' ')" class="fg-gate" :class="{ 'is-closed': index <= step, 'is-now': index === step }">
          <path class="fg-arch" :d="`M${xOf(index) - 24} ${yOf(index) + 26} V${yOf(index) - 8} a24 24 0 0 1 48 0 V${yOf(index) + 26}`" />
          <g class="fg-lock">
            <path :d="`M${xOf(index) - 6} ${yOf(index) + 2} v-5 a6 6 0 0 1 12 0 v5`" />
            <rect :x="xOf(index) - 9" :y="yOf(index) + 2" width="18" height="14" rx="3" />
          </g>
          <text
            v-for="(line, lineIndex) in gate.name"
            :key="line"
            class="fg-name"
            :x="xOf(index)"
            :y="yOf(index) + 48 + lineIndex * 15"
            text-anchor="middle"
          >
            {{ line }}
          </text>
          <text
            v-for="(line, lineIndex) in gate.today"
            :key="line"
            class="fg-today"
            :x="xOf(index)"
            :y="yOf(index) + 92 + lineIndex * 14"
            text-anchor="middle"
          >
            {{ line }}
          </text>
        </g>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.fg-banner {
  fill: none;
  stroke: var(--rs-orange);
  stroke-dasharray: 5 4;
}

.fg-banner-text {
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-orange-deep);
}

.fg-orbit {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-width: 1.4;
  stroke-dasharray: 2 6;
  stroke-linecap: round;
}

.fg-arch {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  stroke-width: 2;
  transition:
    stroke 0.4s ease,
    fill 0.4s ease;
}

.fg-lock path,
.fg-lock rect {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 1.8;
  transition: stroke 0.4s ease;
}

.fg-gate.is-closed .fg-arch {
  stroke: var(--rs-text);
}

.fg-gate.is-closed .fg-lock path,
.fg-gate.is-closed .fg-lock rect {
  stroke: var(--rs-text);
}

.fg-gate.is-now .fg-arch {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.fg-gate.is-now .fg-lock path,
.fg-gate.is-now .fg-lock rect {
  stroke: var(--rs-orange-deep);
}

.fg-name {
  font-size: 11.5px;
  font-weight: 600;
  fill: var(--rs-text-faint);
  transition: fill 0.4s ease;
}

.fg-gate.is-closed .fg-name {
  fill: var(--rs-text);
}

.fg-today {
  font-size: 10px;
  fill: var(--rs-text-faint);
}
</style>
