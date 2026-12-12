<script setup lang="ts">
/**
 * The worked example of "The Missing Feedback Loop in AI-Assisted Software Engineering", one
 * session in five steps, left to right: each step's page (our outline of jsdom) above, and what the
 * server answered below. Two clicks give the same empty answer for two different faults; one call
 * reports the coupon; then the state holds 15 while the page still shows the old total. Every
 * value is the capture's (`story.ts`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { oneLine, quantityOf, totalOf, WALK } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const left = (index: number) => 12 + index * 125;
const WIDTH = 116;
const percent = (WALK.couponState as { percent?: number }).percent;

const COLUMNS = [
  {
    title: ['Click', 'Apply LAUNCH15'],
    page: [`Total: ${totalOf(WALK.pageAfter)}`],
    tool: 'wait_for_event',
    reply: [`events: ${oneLine(WALK.couponWait.events)}`, `timedOut: ${WALK.couponWait.timedOut}`],
  },
  {
    title: ['Ask where', '15 is'],
    page: [`Total: ${totalOf(WALK.pageAfter)}`],
    tool: 'find_in_state',
    reply: [`matches: ${oneLine(WALK.matches)}`, `labels: ${WALK.labelsBefore.join(', ')}`],
  },
  {
    title: ['Click Remove', '(not wired)'],
    page: [`fuel-cell ${quantityOf(WALK.pageAfter)}`],
    tool: 'wait_for_event',
    reply: [`events: ${oneLine(WALK.removeWait.events)}`, `timedOut: ${WALK.removeWait.timedOut}`],
  },
  {
    title: ['Connect the', 'coupon: one call'],
    page: ['reportStore(', '  …, { identify:', "  'Coupon' })"],
    tool: 'status',
    reply: ['labels:', WALK.labelsAfter.join(', ')],
  },
  {
    title: ['Read it', ''],
    page: [`Total: ${totalOf(WALK.pageStill)}`],
    tool: 'get_state Coupon',
    reply: [`{ "percent": ${percent} }`],
  },
];

function columnClass(step: number, index: number): Record<string, boolean> {
  return {
    'is-shown': index <= step,
    'is-now': index === step,
    'is-same': step === 2 && (index === 0 || index === 2),
    'is-connect': index === 3 && step >= 3,
    'is-read': index === 4 && step === 4,
  };
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="loop-walk" viewBox="0 0 640 312" role="img" :aria-label="data.alt">
      <g v-for="(column, index) in COLUMNS" :key="index" class="loop-col" :class="columnClass(step, index)">
        <circle class="loop-col-number" :cx="left(index) + 11" cy="22" r="11" />
        <text class="loop-col-digit" :x="left(index) + 11" y="26" text-anchor="middle">{{ index + 1 }}</text>
        <text class="loop-col-title" :x="left(index) + 28" y="20">{{ column.title[0] }}</text>
        <text class="loop-col-title" :x="left(index) + 28" y="36">{{ column.title[1] }}</text>

        <rect class="loop-col-page" :x="left(index)" y="54" :width="WIDTH" height="82" rx="9" />
        <text class="loop-col-head" :x="left(index) + 10" y="72">{{ index === 3 ? 'code' : 'page' }}</text>
        <text v-for="(line, lineIndex) in column.page" :key="lineIndex" class="loop-col-line is-page" :x="left(index) + 10" :y="96 + lineIndex * 16" xml:space="preserve">{{ line }}</text>

        <rect class="loop-col-reply" :x="left(index)" y="148" :width="WIDTH" height="104" rx="9" />
        <text class="loop-col-head" :x="left(index) + 10" y="166">server</text>
        <text class="loop-col-tool" :x="left(index) + 10" y="188">{{ column.tool }}</text>
        <text v-for="(line, lineIndex) in column.reply" :key="lineIndex" class="loop-col-line is-reply" :x="left(index) + 10" :y="210 + lineIndex * 17">{{ line }}</text>
      </g>
      <g class="loop-bracket" :class="{ 'is-shown': step === 2 }">
        <path :d="`M${left(0) + WIDTH / 2} 258 V270 H${left(2) + WIDTH / 2} V258`" />
        <text :x="left(1) + WIDTH / 2" y="290" text-anchor="middle">two different faults, one answer</text>
      </g>
      <g class="loop-verdict" :class="{ 'is-shown': step === 4 }">
        <text :x="left(4) + WIDTH" y="290" text-anchor="end">state right, screen wrong</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.loop-walk text {
  font-family: var(--rs-font-mono);
}

.loop-col {
  opacity: 0.22;
  transition: opacity 0.45s ease;
}

.loop-col.is-shown {
  opacity: 1;
}

.loop-col-number {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.loop-col.is-now .loop-col-number {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.loop-walk .loop-col-digit {
  font-size: 11px;
  font-weight: 600;
  fill: var(--rs-text);
}

.loop-col.is-now .loop-col-digit {
  fill: #16181c;
}

.loop-walk .loop-col-title {
  font-family: var(--rs-font-body);
  font-size: 11.5px;
  font-weight: 600;
  fill: var(--rs-text);
}

.loop-col-page,
.loop-col-reply {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.4s ease,
    fill 0.4s ease;
}

.loop-col-page {
  fill: var(--rs-paper-tint);
}

.loop-col.is-same .loop-col-reply {
  stroke: var(--rs-text-faint);
  stroke-dasharray: 4 3;
}

.loop-col.is-connect .loop-col-page {
  stroke: var(--rs-orange);
}

.loop-col.is-read .loop-col-reply {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
}

.loop-col.is-read .loop-col-page {
  stroke: var(--rs-text-faint);
  stroke-dasharray: 4 3;
}

.loop-walk .loop-col-head {
  font-size: 9px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.loop-walk .loop-col-tool {
  font-size: 10.5px;
  fill: var(--rs-text);
}

.loop-walk .loop-col-line {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.loop-col.is-connect .loop-col-line.is-page,
.loop-col.is-read .loop-col-line.is-reply {
  fill: var(--rs-orange-deep);
}

.loop-bracket,
.loop-verdict {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.loop-bracket.is-shown,
.loop-verdict.is-shown {
  opacity: 1;
}

.loop-bracket path {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 1.3;
}

.loop-walk .loop-bracket text {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.loop-walk .loop-verdict text {
  font-size: 11px;
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .loop-col,
  .loop-col-number,
  .loop-col-page,
  .loop-col-reply,
  .loop-bracket,
  .loop-verdict {
    transition: none;
  }
}
</style>
