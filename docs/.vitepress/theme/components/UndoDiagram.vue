<script setup lang="ts">
/**
 * Why a savepoint costs nothing: it is the value itself. A later change makes new
 * objects only for what it changes, so the savepoint and the drawing share the rest.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const savepoint = drawing$.peek(); // the value itself',
  'drawing$.shapes.push(circle);',
  '',
  'drawing$.restore(savepoint); // undo',
];

const steps: VisualStep[] = [
  { caption: 'A drawing of two shapes.' },
  { caption: 'A savepoint is the value as it is now: a reference. Nothing is copied, however large the drawing.', line: 0 },
  {
    caption: 'The change makes a new list with one more shape in it. The two old shapes are the same objects, in both.',
    line: 1,
  },
  { caption: 'Undo puts the savepoint back as one change. The drawing is the very value it was.', line: 3 },
];
</script>

<template>
  <StepFrame title="drawing.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 206" role="img" aria-label="A savepoint sharing its unchanged parts with the drawing">
      <text class="rv-quiet" x="12" y="14">the pod</text>
      <text :class="step === 2 ? 'rv-note' : 'rv-quiet'" x="236" y="14">{{ step === 2 ? 'the same two objects, in both' : 'objects in memory' }}</text>
      <text class="rv-quiet" x="468" y="14">history</text>

      <VisualWire d="M172 70 C204 70 204 47 236 47" :state="step === 3 ? 'lit' : 'idle'" />
      <VisualWire d="M172 86 C204 86 204 109 236 109" :state="step === 3 ? 'lit' : 'idle'" />
      <g class="rv-fade" :class="{ 'is-hidden': step !== 2 }">
        <VisualWire d="M92 101 C92 171 170 171 236 171" state="lit" :pulse="step === 2" :beat="step" />
      </g>
      <g class="rv-fade" :class="{ 'is-hidden': step === 0 }">
        <VisualWire d="M468 70 C436 70 436 47 404 47" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
        <VisualWire d="M468 86 C436 86 436 109 404 109" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" :delay="140" />
      </g>

      <VisualNode :x="12" :y="55" :width="160" label="drawing$" :value="step === 2 ? '3 shapes' : '2 shapes'" :state="step === 2 || step === 3 ? 'flash' : 'idle'" :beat="step" />

      <VisualNode :x="236" :y="24" :width="168" label="shape" value="square" :state="step >= 1 ? 'lit' : 'idle'" />
      <VisualNode :x="236" :y="86" :width="168" label="shape" value="triangle" :state="step >= 1 ? 'lit' : 'idle'" />
      <VisualNode :x="236" :y="148" :width="168" label="shape" value="circle" state="flash" :beat="step" note="new" note-place="right" :class="{ 'rv-fade': true, 'is-hidden': step !== 2 }" />

      <VisualNode :x="468" :y="55" :width="160" label="savepoint" value="2 shapes" :state="step === 1 ? 'flash' : step === 3 ? 'lit' : 'idle'" :beat="step" :class="{ 'rv-fade': true, 'is-hidden': step === 0 }" />
    </svg>
  </StepFrame>
</template>
