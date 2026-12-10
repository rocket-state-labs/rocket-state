<script setup lang="ts">
/**
 * Two ways to get a value React owns into a pod: copied in an effect, which costs
 * a render in which the two disagree, and `useSyncedPod()`, which does it in the
 * render that received the value.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  "const isOn = useFlag('new-checkout'); // a hook you do not control",
  '',
  'useEffect(() => flag$.set(isOn), [isOn]); // copied in an effect',
  '',
  'const flag$ = useSyncedPod(isOn); // or: a pod, in the same render',
];

const steps: VisualStep[] = [
  { caption: 'A hook you do not control returns a new value: the flag turns on.', line: 0 },
  {
    caption:
      'Copied in an effect: this render shows the new flag next to the old pod value. For one render they disagree.',
    line: 2,
  },
  { caption: 'Then the effect runs, the pod catches up, and the component renders a second time.', line: 2 },
  {
    caption: 'useSyncedPod() updates the pod during the same render. One render, and the two values never disagree.',
    line: 4,
  },
];
</script>

<template>
  <StepFrame title="CheckoutButton.tsx" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 232" role="img" aria-label="Two ways to copy a React value into a pod">
      <text class="rv-quiet" x="12" y="14">copied in an effect</text>
      <line class="rv-rule" x1="150" y1="10" x2="628" y2="10" />

      <VisualWire d="M200 49 L226 49" :state="step === 2 ? 'lit' : step === 3 ? 'dim' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M414 49 L440 49" :state="step === 2 ? 'lit' : step === 3 ? 'dim' : 'idle'" :pulse="step === 2" :beat="step" :delay="320" />

      <VisualNode :x="12" :y="26" :width="188" label="render 1" value="isOn true · flag$ false" :state="step === 1 ? 'stale' : step === 3 ? 'dim' : step === 2 ? 'idle' : 'idle'" :note="step === 1 ? 'out of step' : undefined" note-place="below" :class="{ 'rv-fade': true, 'is-hidden': step === 0 }" />
      <VisualNode :x="226" :y="26" :width="188" label="effect" value="flag$.set(true)" :state="step === 2 ? 'flash' : 'dim'" :beat="step" :class="{ 'rv-fade': true, 'is-hidden': step < 2 }" />
      <VisualNode :x="440" :y="26" :width="188" label="render 2" value="isOn true · flag$ true" :state="step === 2 ? 'flash' : 'dim'" :beat="step" :class="{ 'rv-fade': true, 'is-hidden': step < 2 }" />

      <text class="rv-quiet" x="12" y="130">useSyncedPod()</text>
      <line class="rv-rule" x1="122" y1="126" x2="628" y2="126" />

      <VisualNode :x="12" :y="142" :width="188" label="render 1" value="isOn true · flag$ true" :state="step === 3 ? 'flash' : 'dim'" :beat="step" :note="step === 3 ? 'one render' : undefined" :class="{ 'rv-fade': true, 'is-hidden': step === 0 }" />
      <text class="rv-quiet rv-fade" :class="{ 'is-hidden': step !== 3 }" x="12" y="210">its readers are told in the commit that follows</text>

      <text class="rv-note rv-fade" :class="{ 'is-hidden': step !== 0 }" x="12" y="62">useFlag() now returns true</text>
    </svg>
  </StepFrame>
</template>
