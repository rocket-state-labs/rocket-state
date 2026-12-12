<script setup lang="ts">
/**
 * How to decide, as a flow: four questions down the left, each answered "yes" by a choice at the
 * right and "no" by the next question. A step lights one question and its answer and quiets what
 * is not asked yet; the last lights the note on a copy for each subtree. Our recommendation, drawn
 * as one: no figure in it is measured.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const QUESTIONS = [
  { question: 'Does the value change rarely?', answer: 'Context', isStore: false },
  { question: 'Do its readers all show what changed?', answer: 'Context', isStore: false },
  { question: 'Independent values you can name?', answer: 'Split contexts', isStore: false },
  { question: 'A derived part, or many writes a second?', answer: 'Store with selectors', isStore: true },
];

const ROW_TOP = 22;
const ROW_SPACE = 58;
const rowY = (index: number) => ROW_TOP + index * ROW_SPACE;

function stateOf(step: number, index: number): 'asked' | 'past' | 'ahead' {
  if (step >= QUESTIONS.length) return 'past';
  if (index === step) return 'asked';
  return index < step ? 'past' : 'ahead';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 282" role="img" :aria-label="data.alt" class="ctx-decide">
      <g v-for="(row, index) in QUESTIONS" :key="row.question" class="ctx-q" :class="`is-${stateOf(step, index)}`">
        <VisualWire
          v-if="index < QUESTIONS.length - 1"
          :d="`M150 ${rowY(index) + 38} L150 ${rowY(index + 1)}`"
          :state="index < step ? 'lit' : 'idle'"
        />
        <text v-if="index < QUESTIONS.length - 1" class="ctx-no" x="160" :y="rowY(index) + 52">no</text>
        <rect class="ctx-q-box" x="0" :y="rowY(index)" width="300" height="38" rx="9" />
        <text class="ctx-q-text" x="16" :y="rowY(index) + 24">{{ row.question }}</text>
        <VisualWire
          :d="`M300 ${rowY(index) + 19} L420 ${rowY(index) + 19}`"
          :state="index === step ? 'lit' : 'idle'"
          :pulse="index === step"
          :beat="step"
        />
        <text class="ctx-yes" x="360" :y="rowY(index) + 13" text-anchor="middle">yes</text>
        <rect class="ctx-a-box" :class="{ 'is-store': row.isStore }" x="420" :y="rowY(index) + 2" width="220" height="34" rx="17" />
        <text class="ctx-a-text" x="530" :y="rowY(index) + 24" text-anchor="middle">{{ row.answer }}</text>
      </g>
      <g class="ctx-note" :class="{ 'is-on': step >= QUESTIONS.length }">
        <rect x="0" y="252" width="640" height="28" rx="8" />
        <text x="16" y="270">Each subtree needs its own copy? Keep a context, and carry the store in it.</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.ctx-q {
  transition: opacity 0.4s ease;
}

.ctx-q.is-ahead {
  opacity: 0.35;
}

.ctx-q-box {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.3s ease;
}

.ctx-q.is-asked .ctx-q-box {
  stroke: var(--rs-text);
  stroke-width: 1.4;
}

.rv-stage svg .ctx-q-text {
  font-family: var(--rs-font-body);
  font-size: 13px;
  fill: var(--rs-text);
}

.rv-stage svg .ctx-yes,
.rv-stage svg .ctx-no {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.ctx-a-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}

.ctx-q.is-asked .ctx-a-box {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .ctx-a-text {
  font-family: var(--rs-font-display);
  font-size: 13.5px;
  font-weight: 600;
  fill: var(--rs-text-muted);
}

.rv-stage svg .ctx-q.is-asked .ctx-a-text {
  fill: var(--rs-orange-deep);
}

.ctx-note rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
  stroke-dasharray: 4 3;
  transition: stroke 0.3s ease;
}

.rv-stage svg .ctx-note text {
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  fill: var(--rs-text-faint);
  transition: fill 0.3s ease;
}

.ctx-note.is-on rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .ctx-note.is-on text {
  fill: var(--rs-text);
}

@media (prefers-reduced-motion: reduce) {
  .ctx-q,
  .ctx-q-box,
  .ctx-a-box,
  .ctx-note rect,
  .rv-stage svg .ctx-note text {
    transition: none;
  }
}
</style>
