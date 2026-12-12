<script setup lang="ts">
/**
 * Who React rendered for each write: `Shop` and its three children, each child reading one value,
 * and under them the values they read, wired to their readers. A write lights the value it
 * changed and the readers of that value; the badge on each child is its count of updates so far,
 * from the capture (`<Profiler>`, counts, not timings).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode, { type NodeState } from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { RenderTreeData } from './visuals.ts';

const props = defineProps<{ data: RenderTreeData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const WIDTH = 180;
const COLUMNS = [0, 230, 460];
const CHILDREN = ['CartBadge', 'TotalLabel', 'CouponField'] as const;
const VALUES = ['Cart.items', 'Total', 'Cart.coupon'];

/** The counts at a step: the last step keeps the last write's. */
function countsAt(step: number) {
  return props.data.rows[Math.min(step, props.data.rows.length - 1)].counts;
}

/** What changed since the step before: the children whose count went up. */
function renderedAt(step: number, child: (typeof CHILDREN)[number]): boolean {
  if (step === 0 || step >= props.data.rows.length) return false;
  return countsAt(step)[child] > countsAt(step - 1)[child];
}

function childState(step: number, index: number): NodeState {
  if (step === 0) return 'flash';
  if (step >= props.data.rows.length) return 'idle';
  return renderedAt(step, CHILDREN[index]) ? 'flash' : 'dim';
}

/** A value lights when its reader rendered (Total and the items change together). */
function valueState(step: number, index: number): NodeState {
  if (step === 0 || step >= props.data.rows.length) return 'idle';
  return renderedAt(step, CHILDREN[index]) ? 'lit' : 'dim';
}

/** A wire wears its value's state: lit, dim, or neither. */
function wireOf(state: NodeState): 'idle' | 'lit' | 'dim' {
  if (state === 'lit' || state === 'dim') return state;
  return 'idle';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 276" role="img" :aria-label="data.alt">
      <!-- Shop's children -->
      <VisualWire v-for="(x, index) in COLUMNS" :key="`child-${index}`" :d="`M320 62 C320 87 ${x + WIDTH / 2} 92 ${x + WIDTH / 2} 112`" :state="step === 0 ? 'lit' : 'idle'" />
      <!-- Each value to its reader, and the items into the total -->
      <VisualWire
        v-for="(x, index) in COLUMNS"
        :key="`read-${index}`"
        :d="`M${x + WIDTH / 2} 224 L${x + WIDTH / 2} 158`"
        :state="wireOf(valueState(step, index))"
        :pulse="valueState(step, index) === 'lit'"
        :beat="step"
      />
      <VisualWire d="M180 247 L230 247" :state="valueState(step, 1) === 'lit' ? 'lit' : 'idle'" :pulse="valueState(step, 1) === 'lit'" :beat="step" />

      <VisualNode
        :x="230"
        :y="16"
        :width="WIDTH"
        label="parent"
        value="Shop"
        :state="step === 0 ? 'flash' : step === data.rows.length ? 'lit' : 'idle'"
        :beat="step"
        :count="countsAt(step).Shop"
        :note="step === data.rows.length ? 'rendered once' : undefined"
      />
      <VisualNode
        v-for="(child, index) in CHILDREN"
        :key="child"
        :x="COLUMNS[index]"
        :y="112"
        :width="WIDTH"
        label="component"
        :value="child"
        :state="childState(step, index)"
        :beat="step"
        :count="countsAt(step)[child]"
      />
      <VisualNode
        v-for="(value, index) in VALUES"
        :key="value"
        :x="COLUMNS[index]"
        :y="224"
        :width="WIDTH"
        :label="index === 1 ? 'computed pod' : 'pod'"
        :value="value"
        :state="valueState(step, index)"
      />
    </svg>
  </StepFrame>
</template>
