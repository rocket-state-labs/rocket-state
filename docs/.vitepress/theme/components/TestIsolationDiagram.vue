<script setup lang="ts">
/**
 * Two tests in one file: what the first wrote is put back by `restorePods()` in
 * `afterEach`, so the second starts from the values the pods were created with.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'afterEach(() => {',
  '  restorePods();',
  '});',
  '',
  "it('adds a todo', () => addTodo('Write tests'));",
  "it('starts empty', () => expect(todos$.get()).toEqual([]));",
];

const steps: VisualStep[] = [
  { caption: 'The file is loaded. Its pods hold the values they were created with.', line: 0 },
  { caption: 'The first test adds a todo. The pod holds it now, and would still hold it in the next test.', line: 4 },
  {
    caption: 'afterEach: restorePods() puts back every pod a test wrote. A pod no test touched is not even looked at.',
    line: 1,
  },
  { caption: 'The second test starts from an empty list, whatever ran before it.', line: 5 },
];
</script>

<template>
  <StepFrame title="todos.test.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 184" role="img" aria-label="restorePods between two tests">
      <VisualWire d="M172 47 L222 47" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <VisualWire d="M418 47 L468 47" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" />
      <VisualWire d="M320 110 L320 70" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />

      <VisualNode :x="12" :y="24" :width="160" label="test 1" value="addTodo()" :state="step === 1 ? 'flash' : step > 1 ? 'dim' : 'idle'" :beat="step" />
      <VisualNode :x="222" :y="24" :width="196" label="todos$" :value="step === 1 ? '1 todo' : 'empty'" :state="step === 1 || step === 2 ? 'flash' : step === 3 ? 'lit' : 'idle'" :beat="step" />
      <VisualNode :x="468" :y="24" :width="160" label="test 2" :value="step === 3 ? 'passes' : 'expects empty'" :state="step === 3 ? 'flash' : 'idle'" :beat="step" />

      <VisualNode :x="222" :y="110" :width="196" label="afterEach" value="restorePods()" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="468" :y="110" :width="160" label="settings$" value="never written" :state="step === 2 ? 'dim' : 'idle'" :note="step === 2 ? 'skipped' : undefined" note-place="below" />
    </svg>
  </StepFrame>
</template>
