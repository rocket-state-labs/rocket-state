<script setup lang="ts">
/**
 * Four reasons React runs a component again, as four wires into one component: its own state, its
 * parent rendering, a context it reads, a store it subscribes to. Each lights in turn; then the
 * gate React.memo puts on the parent's wire closes, and the context's wire still gets through.
 * Conceptual: drawn from React's documentation.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const SOURCES = [
  { label: 'own state', value: 'useState', x: 0, y: 14, wire: 'M170 37 C210 37 210 112 245 112' },
  { label: 'parent rendered', value: 'Shell', x: 0, y: 196, wire: 'M170 219 C210 219 210 138 245 138' },
  { label: 'context value changed', value: 'Object.is', x: 470, y: 14, wire: 'M470 37 C430 37 430 112 395 112' },
  { label: 'store snapshot changed', value: 'Object.is', x: 470, y: 196, wire: 'M470 219 C430 219 430 138 395 138' },
];

function wireState(step: number, index: number): 'idle' | 'lit' | 'dim' {
  if (step < 4) return step === index ? 'lit' : 'idle';
  if (index === 1) return 'dim';
  return step === 5 && index === 2 ? 'lit' : 'idle';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 260" role="img" :aria-label="data.alt">
      <VisualWire v-for="(source, index) in SOURCES" :key="source.label" :d="source.wire" :state="wireState(step, index)" :pulse="wireState(step, index) === 'lit'" :beat="step" />
      <VisualNode
        v-for="(source, index) in SOURCES"
        :key="`node-${source.label}`"
        :x="source.x"
        :y="source.y"
        :width="170"
        :label="source.label"
        :value="source.value"
        :state="wireState(step, index)"
      />
      <VisualNode :x="245" :y="100" :width="150" :height="50" label="component" value="TodoRow" :state="step === 4 ? 'idle' : 'flash'" :beat="step" />
      <g class="rr-gate rv-fade" :class="{ 'is-hidden': step < 4 }">
        <rect x="196" y="150" width="10" height="44" rx="3" />
        <text class="rv-note" x="160" y="250">React.memo: same props, skip</text>
      </g>
      <text class="rv-note rv-fade" :class="{ 'is-hidden': step !== 5 }" x="470" y="100">memo does not stop this one</text>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rr-gate rect {
  fill: var(--rs-orange);
}
</style>
