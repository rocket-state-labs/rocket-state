<script setup lang="ts">
/**
 * The two lanes the cause runs through: the cache's entry for one item and the UI store. The
 * event nearest the bad write in time is circled, then cleared (it changed only the step), and an
 * orange line joins the bad write to the request for one item that began at the first click.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { inWords, shown } from '../capture.ts';
import { axisEnd, axisOf, laneOf, placeMarkers, RIGHT, WIDTH, type LaneId } from './chart.ts';
import { BAD_WRITE, NEAREST, OLD_ANSWER, OLD_FETCH, SHOWN_SHIPPING, STEPS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LANES: Array<{ id: LaneId; name: string; detail: string; y: number }> = [
  { id: 'q1', name: 'Queries', detail: '["shipping",1]', y: 70 },
  { id: 'Ui', name: 'Ui', detail: 'Zustand', y: 168 },
];
const HEIGHT = 250;
const TICKS_Y = 242;

const axis = axisOf(132, axisEnd(STEPS[STEPS.length - 1].offset));
const shownSteps = STEPS.filter((step) => LANES.some((lane) => lane.id === laneOf(step)));
const xs = placeMarkers(shownSteps, axis);
const laneY = (id: LaneId) => LANES.find((lane) => lane.id === id)?.y ?? 0;
const markers = shownSteps.map((step) => ({ step, x: xs.get(step.number) ?? 0, y: laneY(laneOf(step)) }));

const nearestX = xs.get(NEAREST.number) ?? 0;
const fetchX = xs.get(OLD_FETCH.number) ?? 0;
const answerX = xs.get(OLD_ANSWER.number) ?? 0;
const badX = xs.get(BAD_WRITE.number) ?? 0;
const q1 = laneY('q1');
const ui = laneY('Ui');

/** From the fetch, along the cache's lane to its answer, then down into the UI store's write. */
const link = `M${fetchX} ${q1} H${answerX - 14} Q${badX} ${q1} ${badX} ${q1 + 14} V${ui}`;

const stepChange = (NEAREST.event.changes ?? [])[0];
const gap = inWords(BAD_WRITE.offset - NEAREST.offset);
const inFlight = inWords(OLD_ANSWER.offset - OLD_FETCH.offset);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" role="img" :aria-label="data.alt">
        <line v-for="tick in axis.ticks" :key="`grid-${tick.x}`" class="rc-grid" :x1="tick.x" :x2="tick.x" y1="24" :y2="TICKS_Y - 16" />
        <g v-for="lane in LANES" :key="lane.id">
          <text class="rc-lane-name" x="0" :y="lane.y - 2">{{ lane.name }}</text>
          <text class="rc-lane-detail" x="0" :y="lane.y + 12">{{ lane.detail }}</text>
          <line class="rc-lane-line" :x1="axis.left" :x2="RIGHT" :y1="lane.y" :y2="lane.y" />
        </g>

        <g class="rc-fade" :class="{ 'is-shown': step >= 2 }">
          <path class="rc-link" :d="link" />
          <text class="rc-note is-orange" :x="(fetchX + answerX) / 2" :y="q1 - 20" text-anchor="middle">
            the request for one item, {{ inFlight }} ms in flight
          </text>
          <text class="rc-note is-orange" :x="badX + 12" :y="ui + 50" text-anchor="end">same value: {{ shown(SHOWN_SHIPPING) }}</text>
        </g>

        <circle class="rc-ring rc-fade" :class="{ 'is-shown': step === 0, 'is-quiet': step >= 1 }" :cx="nearestX" :cy="ui" r="17" />
        <text class="rc-note rc-fade" :class="{ 'is-shown': step === 0 }" :x="nearestX - 24" :y="ui - 24" text-anchor="end">
          nearest in time: {{ gap }} ms before the bad write
        </text>
        <text class="rc-note rc-fade" :class="{ 'is-shown': step >= 1, 'is-quiet': step >= 2 }" :x="nearestX - 24" :y="ui - 24" text-anchor="end">
          changed only {{ stepChange?.path }}: {{ shown(stepChange?.before) }} → {{ shown(stepChange?.after) }}
        </text>

        <g
          v-for="marker in markers"
          :key="marker.step.number"
          class="rc-marker is-lit"
          :class="{
            'is-culprit': step >= 2 && (marker.step === BAD_WRITE || marker.step === OLD_ANSWER || marker.step === OLD_FETCH),
            'is-dim': step >= 1 && marker.step === NEAREST,
          }"
        >
          <circle :cx="marker.x" :cy="marker.y" r="10" />
          <text :x="marker.x" :y="marker.y + 3.6" text-anchor="middle">{{ marker.step.number }}</text>
        </g>

        <text v-for="tick in axis.ticks" :key="`tick-${tick.x}`" class="rc-tick-label" :x="tick.x" :y="TICKS_Y" :text-anchor="tick.anchor">
          {{ tick.label }}
        </text>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./chart.css"></style>
