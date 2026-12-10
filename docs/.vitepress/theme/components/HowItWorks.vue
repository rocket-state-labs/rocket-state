<script setup lang="ts">
/**
 * The whole library in one drawing: a pod, the three kinds of thing that read
 * it, a wait that fires once, and a launch.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode, { type NodeState } from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const cart$ = pod({ items: [] });',
  'const total$ = pod(() => sum(cart$.items.get()));',
  'satellite(() => saveDraft(cart$.items.get()));',
  'const count = usePodValue(cart$.items.length); // in <CartBadge />',
  'liftoff(() => cart$.items.length.get() > 0, openCheckout);',
  '',
  'cart$.items.push(rocket);',
  'launchPods(() => { cart$.items.push(fuel); cart$.items.push(suit); });',
];

const steps: VisualStep[] = [
  { caption: 'A pod holds a value. Objects and arrays expose every key as a child pod.', line: 0 },
  {
    caption: 'Whatever reads a pod with .get() is remembered: a computed pod, a satellite, a component.',
    line: 1,
  },
  { caption: 'A write tells exactly those readers. Nothing else in the app runs.', line: 6 },
  { caption: 'liftoff() waited until the cart had an item, and now runs. Once.', line: 4 },
  {
    caption: 'launchPods() groups several writes into one launch: two items arrive, and each reader reacts once.',
    line: 7,
  },
];

const ITEMS = ['0 items', '0 items', '1 item', '1 item', '3 items'];
const TOTALS = ['$0', '$0', '$40', '$40', '$95'];
const RUNS = [0, 0, 1, 1, 2];

function reader(step: number): NodeState {
  if (step === 1) {
    return 'lit';
  }
  return step === 2 || step === 4 ? 'flash' : 'idle';
}
</script>

<template>
  <StepFrame title="cart.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 262" role="img" aria-label="A pod and the things that read it">
      <VisualWire d="M196 104 C310 104 290 37 410 37" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 2 || step === 4" :beat="step" />
      <VisualWire d="M196 118 L410 118" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 2 || step === 4" :beat="step" />
      <VisualWire d="M196 132 C310 132 290 199 410 199" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 2 || step === 4" :beat="step" />
      <VisualWire d="M108 144 L108 208" :state="step >= 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" />

      <text class="rv-quiet rv-fade" :class="{ 'is-hidden': step !== 1 }" x="20" y="80">.get() is remembered</text>
      <text class="rv-note rv-fade" :class="{ 'is-hidden': step !== 4 }" x="20" y="80">two writes, one launch</text>

      <VisualNode :x="20" :y="92" :width="176" :height="52" label="pod · cart$" :value="ITEMS[step]" :state="step === 0 ? 'lit' : step === 2 || step === 4 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="410" :y="14" :width="214" label="computed · total$" :value="TOTALS[step]" :state="reader(step)" :beat="step" :count="RUNS[step]" />
      <VisualNode :x="410" :y="95" :width="214" label="satellite · saveDraft" :value="step >= 2 ? `saved ${ITEMS[step]}` : 'saved 0 items'" :state="reader(step)" :beat="step" :count="RUNS[step]" />
      <VisualNode :x="410" :y="176" :width="214" label="component · CartBadge" :value="step >= 4 ? '3' : step >= 2 ? '1' : '0'" :state="reader(step)" :beat="step" :count="RUNS[step]" />
      <VisualNode :x="20" :y="208" :width="230" label="liftoff · cart has items" :value="step >= 3 ? 'opened the checkout' : 'waiting'" :state="step === 3 ? 'flash' : step < 3 ? 'stale' : 'idle'" :beat="step" :count="step >= 3 ? 1 : 0" />
    </svg>
  </StepFrame>
</template>
