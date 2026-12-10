<script setup lang="ts">
/**
 * A list loses its first item: the pod of each item that stays moves up with its
 * item and is told nothing, and the pod of the item that left is detached.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const tasks$ = pod([plan, build, ship]);',
  'const ship$ = tasks$[2]; // a pod you keep',
  '',
  'tasks$.remove((task) => task.id === plan.id);',
];

const steps: VisualStep[] = [
  { caption: 'Three items, and a pod for each. ship$ is the pod of the third.', line: 1 },
  {
    caption: 'The first item is removed. Its pod leaves the list, and the pods of Build and Ship move up with their items: they are told nothing (their counts stay 0).',
    line: 3,
  },
  {
    caption: 'ship$ is tasks$[1] now: the same pod, at a new position. The pod of the item that left is detached and reads undefined.',
    line: 3,
  },
];

const ROW = 62;

/** A pair (an item and its pod) moves from its row to the one above when the list loses its first item. */
function rowShift(step: number): Record<string, string> {
  if (step === 0) {
    return { transform: 'translate(0, 0)' };
  }
  // The pod of the item that left moves out of the way first
  return { transform: `translate(0, ${-ROW}px)`, transitionDelay: '0.28s' };
}
</script>

<template>
  <StepFrame title="tasks.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 202" role="img" aria-label="Item pods following their items when a list resizes">
      <text class="rv-quiet" x="12" y="14">position</text>
      <text class="rv-quiet" x="112" y="14">item</text>
      <text class="rv-quiet" x="292" y="14">its pod</text>
      <text class="rv-quiet rv-fade" :class="{ 'is-hidden': step === 0 }" x="488" y="14">not in the list</text>
      <text v-for="(row, index) in 3" :key="row" class="rv-slot rv-fade" :class="{ 'is-hidden': step > 0 && index === 2 }" x="12" :y="52 + index * ROW">tasks$[{{ index }}]</text>

      <!-- The item that leaves fades; its pod moves out of the list -->
      <g class="rv-fade" :class="{ 'is-hidden': step > 0 }">
        <VisualWire d="M252 47 L292 47" />
        <VisualNode :x="112" :y="24" :width="140" label="item" value="Plan" />
      </g>
      <g class="rv-move" :style="{ transform: step === 0 ? 'translate(0, 0)' : 'translate(196px, 0)' }">
        <VisualNode :x="292" :y="24" :width="140" label="pod" :value="step === 0 ? 'plan$' : 'undefined'" :state="step === 1 ? 'flash' : step === 2 ? 'stale' : 'idle'" :beat="step" :count="step >= 1 ? 1 : 0" :note="step >= 1 ? 'detached' : undefined" note-place="below" />
      </g>

      <g class="rv-move" :style="rowShift(step)">
        <VisualWire :d="`M252 ${47 + ROW} L292 ${47 + ROW}`" :state="step >= 1 ? 'lit' : 'idle'" />
        <VisualNode :x="112" :y="24 + ROW" :width="140" label="item" value="Build" :state="step >= 1 ? 'lit' : 'idle'" />
        <VisualNode :x="292" :y="24 + ROW" :width="140" label="pod" value="build$" :state="step >= 1 ? 'lit' : 'idle'" :count="0" />
      </g>

      <g class="rv-move" :style="rowShift(step)">
        <VisualWire :d="`M252 ${47 + ROW * 2} L292 ${47 + ROW * 2}`" :state="step >= 1 ? 'lit' : 'idle'" />
        <VisualNode :x="112" :y="24 + ROW * 2" :width="140" label="item" value="Ship" :state="step >= 1 ? 'lit' : 'idle'" />
        <VisualNode :x="292" :y="24 + ROW * 2" :width="140" label="pod" value="ship$" :state="step >= 1 ? 'lit' : 'idle'" :count="0" :note="step === 2 ? 'the same pod' : undefined" />
      </g>
    </svg>
  </StepFrame>
</template>
