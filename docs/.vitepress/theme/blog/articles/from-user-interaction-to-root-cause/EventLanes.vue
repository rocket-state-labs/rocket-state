<script setup lang="ts">
/**
 * The run's events on four lanes (the cart, the cache's two entries, the UI store) against the
 * milliseconds after the first click, each numbered as the article's table numbers it. Then the
 * rule, checked after each event, and the total the page showed. The last event breaks the rule.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { axisEnd, axisOf, laneOf, placeMarkers, WIDTH, RIGHT, type LaneId } from './chart.ts';
import { BAD_WRITE, SCREEN, STEPS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LANES: Array<{ id: LaneId; name: string; detail: string; y: number }> = [
  { id: 'Cart', name: 'Cart', detail: 'Zustand', y: 40 },
  { id: 'q1', name: 'Queries', detail: '["shipping",1]', y: 90 },
  { id: 'q2', name: 'Queries', detail: '["shipping",2]', y: 140 },
  { id: 'Ui', name: 'Ui', detail: 'Zustand', y: 190 },
];
const RULE_Y = 244;
const TOTAL_Y = 284;
const TICKS_Y = 322;
const HEIGHT = 330;

const axis = axisOf(132, axisEnd(STEPS[STEPS.length - 1].offset));
const xs = placeMarkers(STEPS, axis);
const laneY = (id: LaneId) => LANES.find((lane) => lane.id === id)?.y ?? 0;

const markers = STEPS.map((step, order) => ({ step, order, x: xs.get(step.number) ?? 0, y: laneY(laneOf(step)) }));

/** The totals the page showed, each where it first appeared. */
const totals = SCREEN.filter((line, index) => index === 0 || line.total !== SCREEN[index - 1].total).map((line, order, all) => ({
  x: axis.xOf(line.ms),
  text: line.total,
  order,
  isLast: order === all.length - 1,
}));

const culpritX = xs.get(BAD_WRITE.number) ?? 0;
const culpritChange = (BAD_WRITE.event.changes ?? []).find((change) => change.path === 'Ui.shipping.count');
const culpritText = `${BAD_WRITE.action}: count ${String(culpritChange?.before)} → ${String(culpritChange?.after)}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" role="img" :aria-label="data.alt">
        <line v-for="tick in axis.ticks" :key="`grid-${tick.x}`" class="rc-grid" :x1="tick.x" :x2="tick.x" y1="18" :y2="TOTAL_Y + 16" />
        <g v-for="lane in LANES" :key="lane.id + lane.detail">
          <text class="rc-lane-name" x="0" :y="lane.y - 2">{{ lane.name }}</text>
          <text class="rc-lane-detail" x="0" :y="lane.y + 12">{{ lane.detail }}</text>
          <line class="rc-lane-line" :x1="axis.left" :x2="RIGHT" :y1="lane.y" :y2="lane.y" />
        </g>

        <text class="rc-row-label" x="0" :y="RULE_Y + 4">rule holds</text>
        <text class="rc-row-label" x="0" :y="TOTAL_Y + 4">page total</text>

        <g
          v-for="marker in markers"
          :key="marker.step.number"
          class="rc-marker"
          :class="{
            'is-lit': step >= 1,
            'is-culprit': step >= 3 && marker.step === BAD_WRITE,
          }"
          :style="{ transitionDelay: step === 1 ? `${marker.order * 110}ms` : '0ms' }"
        >
          <circle :cx="marker.x" :cy="marker.y" r="10" :style="{ transitionDelay: step === 1 ? `${marker.order * 110}ms` : '0ms' }" />
          <text :x="marker.x" :y="marker.y + 3.6" text-anchor="middle" :style="{ transitionDelay: step === 1 ? `${marker.order * 110}ms` : '0ms' }">{{ marker.step.number }}</text>
        </g>

        <g
          v-for="marker in markers"
          :key="`rule-${marker.step.number}`"
          class="rc-check rc-fade"
          :class="[
            marker.step.ruleHolds ? 'is-yes' : 'is-no',
            { 'is-shown': (step === 2 && marker.step.ruleHolds) || step >= 3 },
          ]"
          :style="{ transitionDelay: step === 2 ? `${marker.order * 110}ms` : '0ms' }"
        >
          <path v-if="marker.step.ruleHolds" :d="`M${marker.x - 5} ${RULE_Y} l3.5 3.8 l6.5 -7.6`" />
          <path v-else :d="`M${marker.x - 6} ${RULE_Y - 6} l12 12 M${marker.x + 6} ${RULE_Y - 6} l-12 12`" />
        </g>

        <g
          v-for="total in totals"
          :key="`total-${total.order}`"
          class="rc-pill rc-fade"
          :class="{ 'is-shown': step >= 1, 'is-wrong': step >= 3 && total.isLast }"
          :style="{ transitionDelay: step === 1 ? `${total.order * 260}ms` : '0ms' }"
        >
          <rect :x="total.x - 17" :y="TOTAL_Y - 11" width="34" height="21" rx="10.5" />
          <text :x="total.x" :y="TOTAL_Y + 3.5" text-anchor="middle">{{ total.text }}</text>
        </g>

        <text class="rc-note is-orange rc-fade" :class="{ 'is-shown': step >= 3 }" :x="culpritX + 12" :y="laneY('Ui') + 30" text-anchor="end">
          {{ culpritText }}
        </text>

        <text v-for="tick in axis.ticks" :key="`tick-${tick.x}`" class="rc-tick-label" :x="tick.x" :y="TICKS_Y" :text-anchor="tick.anchor">
          {{ tick.label }}
        </text>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./chart.css"></style>
