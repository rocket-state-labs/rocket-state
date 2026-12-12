<script setup lang="ts">
/**
 * Four ways to look at one app: the source, the screen, the state's events and a test, each as a
 * small window with the question it answers and what it leaves out; then an orbit joins them, and
 * the events, the one this article adds, light. Conceptual: the article's table, drawn.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const WIDTH = 146;
const GAP = 18;
const TOP = 12;
const HEIGHT = 96;
const xOf = (index: number) => index * (WIDTH + GAP);

const WINDOWS = [
  { kind: 'source', name: 'source', answers: ['what the code is', 'meant to do'], misses: ['not what ran,', 'or in what order'] },
  { kind: 'screen', name: 'screen', answers: ['what a user saw', 'and requested'], misses: ['not what the app', 'remembered'] },
  { kind: 'events', name: 'state events', answers: ['which store changed,', 'by what, in order'], misses: ['not why the code', 'is written that way'] },
  { kind: 'test', name: 'a test', answers: ['whether a', 'behaviour holds'], misses: ['not what is wrong', 'before it exists'] },
];
const orbit = `M${xOf(0) + WIDTH / 2} ${TOP + HEIGHT + 104} Q320 ${TOP + HEIGHT + 150} ${xOf(3) + WIDTH / 2} ${TOP + HEIGHT + 104}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" viewBox="0 0 640 266" role="img" :aria-label="data.alt">
        <path class="fw-orbit rc-fade" :class="{ 'is-shown': step === 2 }" :d="orbit" />
        <g
          v-for="(window, index) in WINDOWS"
          :key="window.kind"
          class="fw-window"
          :class="{ 'is-lit': step === 2 && window.kind === 'events' }"
          :style="{ transitionDelay: step === 0 ? `${index * 150}ms` : '0ms' }"
        >
          <rect class="fw-frame" :x="xOf(index)" :y="TOP" :width="WIDTH" :height="HEIGHT" rx="10" />
          <line class="fw-bar" :x1="xOf(index)" :x2="xOf(index) + WIDTH" :y1="TOP + 22" :y2="TOP + 22" />
          <circle v-for="dot in 3" :key="dot" class="fw-dot" :cx="xOf(index) + 4 + dot * 9" :cy="TOP + 11" r="2.6" />
          <text class="fw-name" :x="xOf(index) + WIDTH - 10" :y="TOP + 15" text-anchor="end">{{ window.name }}</text>
          <g v-if="window.kind === 'source'">
            <rect v-for="line in 4" :key="line" class="fw-ink" :x="xOf(index) + 14 + (line % 2) * 12" :y="TOP + 28 + line * 12" :width="[70, 92, 56, 80][line - 1]" height="5" rx="2.5" />
          </g>
          <g v-else-if="window.kind === 'screen'">
            <rect class="fw-ink" :x="xOf(index) + 14" :y="TOP + 34" :width="WIDTH - 28" height="10" rx="5" />
            <rect class="fw-button" :x="xOf(index) + 14" :y="TOP + 54" width="66" height="18" rx="5" />
            <rect class="fw-ink" :x="xOf(index) + 14" :y="TOP + 80" width="90" height="5" rx="2.5" />
          </g>
          <g v-else-if="window.kind === 'events'">
            <g v-for="row in 3" :key="row">
              <circle class="fw-event" :cx="xOf(index) + 20" :cy="TOP + 26 + row * 18" r="4" />
              <rect class="fw-ink" :x="xOf(index) + 32" :y="TOP + 23.5 + row * 18" :width="[84, 64, 96][row - 1]" height="5" rx="2.5" />
            </g>
          </g>
          <g v-else>
            <path class="fw-pass" :d="`M${xOf(index) + 16} ${TOP + 56} l5 5 l10 -11`" />
            <rect class="fw-ink" :x="xOf(index) + 38" :y="TOP + 52" width="74" height="6" rx="3" />
            <rect class="fw-ink" :x="xOf(index) + 16" :y="TOP + 74" width="58" height="5" rx="2.5" />
          </g>
          <text v-for="(line, lineIndex) in window.answers" :key="line" class="fw-answer" :x="xOf(index)" :y="TOP + HEIGHT + 22 + lineIndex * 16">
            {{ line }}
          </text>
          <text
            v-for="(line, lineIndex) in window.misses"
            :key="line"
            class="fw-miss rc-fade"
            :class="{ 'is-shown': step >= 1 }"
            :x="xOf(index)"
            :y="TOP + HEIGHT + 62 + lineIndex * 15"
          >
            {{ line }}
          </text>
        </g>
        <text class="rc-note rc-fade" :class="{ 'is-shown': step === 2 }" x="320" y="262" text-anchor="middle">read together</text>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.fw-frame {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.4s ease,
    fill 0.4s ease;
}

.fw-window.is-lit .fw-frame {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 2;
}

.fw-bar {
  stroke: var(--rs-border);
}

.fw-dot {
  fill: var(--rs-border-strong);
}

.fw-name {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.fw-ink {
  fill: var(--rs-border-strong);
}

.fw-button {
  fill: var(--rs-text);
}

.fw-event {
  fill: var(--rs-text-muted);
  transition: fill 0.4s ease;
}

.fw-window.is-lit .fw-event {
  fill: var(--rs-orange);
}

.fw-pass {
  fill: none;
  stroke: var(--rs-green);
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rc-chart .fw-answer {
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  font-weight: 600;
  fill: var(--rs-text);
}

.fw-miss {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.fw-orbit {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.5;
  stroke-dasharray: 2 6;
  stroke-linecap: round;
}
</style>
