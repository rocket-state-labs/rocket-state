<script setup lang="ts">
/**
 * Events on a time axis, in steps: a cursor runs along each run's axis to the event the step has
 * reached, and each event it passes lights, with what it changed above it and what the screen
 * showed below. Several runs stack, one above the other, on the same scale, so two versions of a
 * program can be read side by side. The cursor moves on a spring (`landing/spring.ts`), as the
 * home page's pieces do; a reader who asked for less motion sees it where it ends.
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import StepFrame, { type VisualStep } from '../../components/StepFrame.vue';
import { usePrefersReducedMotion } from '../../components/useInView';
import { createSpring, isSpringAtRest, stepSpring, type Spring } from '../../landing/spring';
import { layOutTimeline, TIMELINE_WIDTH } from './timelineLayout.ts';
import type { TimelineData } from './types.ts';

const props = defineProps<{ data: TimelineData }>();
const layout = computed(() => layOutTimeline(props.data));
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));
const prefersReducedMotion = usePrefersReducedMotion();

/** Where a run's cursor stands at a step: on the last event it has reached, or at the axis's start. */
function cursorTarget(step: number, run: number): number {
  const reached = props.data.steps[step].reached[run] ?? 0;
  if (reached === 0) return layout.value.left;
  return layout.value.runs[run].events[reached - 1].x;
}

const springs: Spring[] = props.data.runs.map((_, run) => createSpring(cursorTarget(0, run), 120, 17));
const cursors = ref(springs.map((spring) => spring.value));
let frame = 0;
let lastTime = 0;

function animate(time: number): void {
  // At most 50 ms at once, in steps of 4 ms: a tab that was hidden does not jump
  let seconds = Math.min(0.05, (time - lastTime) / 1000);
  lastTime = time;
  while (seconds > 0) {
    const slice = Math.min(0.004, seconds);
    springs.forEach((spring) => stepSpring(spring, slice));
    seconds -= slice;
  }
  cursors.value = springs.map((spring) => spring.value);
  frame = springs.every(isSpringAtRest) ? 0 : requestAnimationFrame(animate);
}

/** Called by the frame with each step it shows: the cursors move to it. */
function moveTo(step: number): void {
  springs.forEach((spring, run) => {
    spring.target = cursorTarget(step, run);
    if (prefersReducedMotion.value) {
      spring.value = spring.target;
      spring.velocity = 0;
    }
  });
  if (typeof requestAnimationFrame !== 'undefined' && frame === 0) {
    lastTime = performance.now();
    frame = requestAnimationFrame(animate);
  }
}

onBeforeUnmount(() => {
  if (frame !== 0) cancelAnimationFrame(frame);
});

function isReached(step: number, run: number, event: number): boolean {
  return event < (props.data.steps[step].reached[run] ?? 0);
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }" @step="moveTo">
    <svg
      class="bv-timeline"
      :viewBox="`0 0 ${TIMELINE_WIDTH} ${layout.height}`"
      role="img"
      :aria-label="data.alt"
    >
      <g v-for="(run, runIndex) in data.runs" :key="runIndex" class="bv-run">
        <text v-if="run.label" class="bv-run-label" x="0" :y="layout.runs[runIndex].labelY">{{ run.label }}</text>
        <line class="bv-axis" :x1="layout.left" :x2="layout.right" :y1="layout.runs[runIndex].axisY" :y2="layout.runs[runIndex].axisY" />
        <line
          class="bv-axis-run"
          :x1="layout.left"
          :x2="cursors[runIndex]"
          :y1="layout.runs[runIndex].axisY"
          :y2="layout.runs[runIndex].axisY"
        />
        <g
          v-for="(event, eventIndex) in run.events"
          :key="eventIndex"
          class="bv-event"
          :class="{
            'is-reached': isReached(step, runIndex, eventIndex),
            'is-culprit': event.isCulprit === true,
            'is-focus': data.steps[step].focus === eventIndex,
          }"
        >
          <text
            v-for="(change, changeIndex) in event.changes"
            :key="changeIndex"
            class="bv-change"
            :x="layout.runs[runIndex].events[eventIndex].changesX"
            :y="layout.runs[runIndex].events[eventIndex].changeYs[changeIndex]"
            text-anchor="middle"
          >{{ change }}</text>
          <text
            v-if="event.changes.length === 0"
            class="bv-change is-none"
            :x="layout.runs[runIndex].events[eventIndex].changesX"
            :y="layout.runs[runIndex].events[eventIndex].changeYs[0] ?? 16"
            text-anchor="middle"
          >no changes</text>
          <text
            class="bv-action"
            :x="layout.runs[runIndex].events[eventIndex].actionX"
            :y="layout.runs[runIndex].actionY"
            text-anchor="middle"
          >{{ event.label }}</text>
          <circle class="bv-marker" :cx="layout.runs[runIndex].events[eventIndex].x" :cy="layout.runs[runIndex].axisY" r="6.5" />
          <g class="bv-badge">
            <rect
              :x="layout.runs[runIndex].events[eventIndex].badgeX - layout.runs[runIndex].events[eventIndex].badgeWidth / 2"
              :y="layout.runs[runIndex].badgeY"
              :width="layout.runs[runIndex].events[eventIndex].badgeWidth"
              height="22"
              rx="11"
            />
            <text :x="layout.runs[runIndex].events[eventIndex].badgeX" :y="layout.runs[runIndex].badgeY + 15" text-anchor="middle">{{ event.badge }}</text>
          </g>
        </g>
        <line class="bv-cursor" :x1="cursors[runIndex]" :x2="cursors[runIndex]" :y1="layout.runs[runIndex].actionY + 6" :y2="layout.runs[runIndex].axisY + 10" />
      </g>
      <g v-if="data.arrow" class="bv-arrow">
        <line :x1="layout.xOf(data.arrow.from)" :x2="layout.xOf(data.arrow.to)" :y1="layout.arrowY" :y2="layout.arrowY" />
        <path :d="`M${layout.xOf(data.arrow.to) - 7} ${layout.arrowY - 4.5} L${layout.xOf(data.arrow.to)} ${layout.arrowY} L${layout.xOf(data.arrow.to) - 7} ${layout.arrowY + 4.5}`" />
        <text :x="(layout.xOf(data.arrow.from) + layout.xOf(data.arrow.to)) / 2" :y="layout.arrowY - 7" text-anchor="middle">{{ data.arrow.text }}</text>
      </g>
      <g v-if="data.origin" class="bv-origin">
        <rect :x="layout.xOf(data.origin.at) - 4" :y="layout.originY - 13" width="8" height="8" :transform="`rotate(45 ${layout.xOf(data.origin.at)} ${layout.originY - 9})`" />
        <text :x="layout.xOf(data.origin.at) + 12" :y="layout.originY - 5">{{ data.origin.text }}</text>
      </g>
      <g class="bv-ticks">
        <text v-for="tick in layout.ticks" :key="tick.x" :x="tick.x" :y="layout.ticksY" :text-anchor="tick.anchor">{{ tick.label }}</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>
