<script setup lang="ts">
/**
 * One click, read two ways: the screen changes once (its lines as the script read them, not
 * timed), and the store changes twice (the two `order/placed` events, with the milliseconds the
 * server stamped). Every value is the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { inWords } from '../capture.ts';
import { SCREEN, WRITES } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const CLICK_X = 236;
const SCREEN_Y = 82;
const STATE_Y = 150;
const WRITE_GAP = 40;
const HEIGHT = STATE_Y + WRITES.length * WRITE_GAP + 10;

const writes = WRITES.map((write, index) => {
  const change = write.changes?.[0];
  const after = change?.after as { id: number; total: number } | undefined;
  return {
    y: STATE_Y + index * WRITE_GAP,
    action: write.action?.type ?? '',
    path: (change?.path ?? '').replace(/^Orders\./, ''),
    value: `id ${after?.id}, total ${after?.total}`,
    ms: `${inWords(write.msSinceSessionStart)} ms`,
  };
});
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" :viewBox="`0 0 640 ${HEIGHT}`" role="img" :aria-label="data.alt">
        <text class="rc-row-label" x="0" :y="SCREEN_Y + 4">screen</text>
        <text class="rc-row-label" x="0" :y="STATE_Y + 4">state</text>
        <text class="rc-lane-detail" x="0" :y="STATE_Y + 20">Orders</text>
        <line class="cw-lane" x1="88" x2="640" :y1="SCREEN_Y" :y2="SCREEN_Y" />
        <line class="cw-lane" x1="88" x2="640" :y1="STATE_Y" :y2="STATE_Y" />

        <g class="cw-click" :class="{ 'is-lit': step === 0 }">
          <line :x1="CLICK_X" :x2="CLICK_X" y1="30" :y2="HEIGHT - 6" />
          <circle :cx="CLICK_X" cy="24" r="8" />
          <text :x="CLICK_X + 16" y="28">one click on Place order</text>
        </g>

        <g class="cw-pill">
          <rect x="96" :y="SCREEN_Y - 14" :width="CLICK_X - 108" height="28" rx="14" />
          <text :x="(96 + CLICK_X - 12) / 2" :y="SCREEN_Y + 4" text-anchor="middle">{{ SCREEN[0] }}</text>
        </g>
        <g class="cw-pill is-after rc-fade" :class="{ 'is-shown': step >= 1 }">
          <rect :x="CLICK_X + 12" :y="SCREEN_Y - 14" width="290" height="28" rx="14" />
          <text :x="CLICK_X + 157" :y="SCREEN_Y + 4" text-anchor="middle">{{ SCREEN[1] }}</text>
        </g>
        <text class="rc-note rc-fade" :class="{ 'is-shown': step >= 1 }" x="640" :y="SCREEN_Y + 30" text-anchor="end">once, and right</text>

        <g
          v-for="(write, index) in writes"
          :key="write.path"
          class="cw-write rc-fade"
          :class="{ 'is-shown': step >= 2 }"
          :style="{ transitionDelay: step === 2 ? `${index * 120}ms` : '0ms' }"
        >
          <circle :cx="CLICK_X + 24" :cy="write.y" r="6" />
          <rect :x="CLICK_X + 38" :y="write.y - 14" width="366" height="28" rx="8" />
          <text class="cw-action" :x="CLICK_X + 50" :y="write.y + 4">{{ write.action }}</text>
          <text class="cw-path" :x="CLICK_X + 156" :y="write.y + 4">{{ write.path }}: {{ write.value }}</text>
          <text class="cw-ms" :x="CLICK_X + 394" :y="write.y + 4" text-anchor="end">{{ write.ms }}</text>
        </g>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.cw-lane {
  stroke: var(--rs-border);
  stroke-dasharray: 2 4;
}

.cw-click line {
  stroke: var(--rs-text-muted);
  stroke-width: 1.4;
  stroke-dasharray: 4 4;
}

.cw-click circle {
  fill: var(--rs-text);
  transition: fill 0.4s ease;
}

.cw-click.is-lit circle {
  fill: var(--rs-orange);
}

.cw-click text {
  font-size: 11px;
  fill: var(--rs-text);
}

.cw-pill rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.cw-pill text {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.cw-pill.is-after rect {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.cw-pill.is-after text {
  fill: var(--rs-green-deep);
  font-weight: 600;
}

.cw-write circle {
  fill: var(--rs-orange);
}

.cw-write rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.cw-action {
  font-size: 11.5px;
  font-weight: 600;
  fill: var(--rs-orange-deep);
}

.cw-path,
.cw-ms {
  font-size: 11px;
  fill: var(--rs-text);
}
</style>
