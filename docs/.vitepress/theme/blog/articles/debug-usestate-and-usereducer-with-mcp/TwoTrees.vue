<script setup lang="ts">
/**
 * Why the draft was thrown away, as two small trees side by side. Left, `CouponForm` declared
 * inside `Checkout`: the second render puts a new function at the same place, so React drops the
 * first one with its draft (it ends, in orange) and the new one starts empty. Right, declared
 * once: the same function on both renders, and the draft stays. Conceptual; the values are the
 * capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { ANTENNA, FIXED_STEPS, TYPED } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const KEPT = FIXED_STEPS[2].box;
const panels = [
  { x: 8, title: 'Declared inside Checkout', isNested: true },
  { x: 332, title: 'Declared once, at the top', isNested: false },
];
/** A draft as the tile shows it: in quotes, or the word for an empty one. */
const quoted = (value: string) => (value === '' ? 'empty' : JSON.stringify(value));
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 226" role="img" :aria-label="data.alt" class="tt-drawing">
      <g v-for="panel in panels" :key="panel.title" class="tt-panel">
        <rect class="tt-panel-frame" :x="panel.x" y="0" width="300" height="222" rx="12" />
        <text class="rv-quiet" :x="panel.x + 16" y="24">{{ panel.title }}</text>

        <VisualNode
          :x="panel.x + 70"
          :y="38"
          :width="160"
          :height="44"
          label="Checkout renders"
          :value="step === 0 ? 'render 1' : 'render 2'"
          :state="step === 1 ? 'flash' : 'idle'"
          :beat="step"
        />
        <VisualWire :d="`M${panel.x + 150} 82 L${panel.x + 150} 124`" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />

        <!-- The place in the tree, which both renders fill -->
        <rect class="tt-slot" :x="panel.x + 40" y="124" width="220" height="60" rx="12" />

        <template v-if="panel.isNested">
          <g class="tt-swap" :class="{ 'is-gone': step >= 1 }">
            <VisualNode :x="panel.x + 50" :y="132" :width="200" :height="44" label="CouponForm (a) draft" :value="quoted(TYPED)" />
          </g>
          <g class="tt-swap is-new" :class="{ 'is-here': step >= 1 }">
            <VisualNode :x="panel.x + 50" :y="132" :width="200" :height="44" label="CouponForm (b) draft" :value="quoted(ANTENNA.box)" :state="step === 1 ? 'stale' : 'idle'" />
          </g>
          <text class="tt-ended" :class="{ 'is-shown': step >= 1 }" :x="panel.x + 150" y="204" text-anchor="middle">(a) ended, its draft discarded</text>
        </template>
        <template v-else>
          <VisualNode
            :x="panel.x + 50"
            :y="132"
            :width="200"
            :height="44"
            label="CouponForm draft"
            :value="quoted(KEPT)"
            :state="step === 2 ? 'lit' : 'idle'"
          />
          <text class="tt-kept" :class="{ 'is-shown': step >= 1 }" :x="panel.x + 150" y="204" text-anchor="middle">same component, same draft</text>
        </template>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.tt-panel-frame {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.tt-slot {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 4;
}

.tt-swap {
  transition: opacity 0.5s ease;
}

.tt-swap.is-gone {
  opacity: 0;
}

.tt-swap.is-new {
  opacity: 0;
}

.tt-swap.is-new.is-here {
  opacity: 1;
  transition-delay: 0.35s;
}

.rv-stage svg .tt-ended,
.rv-stage svg .tt-kept {
  font-size: 10px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0;
  transition: opacity 0.4s ease 0.4s;
}

.rv-stage svg .tt-ended {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .tt-kept {
  fill: var(--rs-text-faint);
}

.rv-stage svg .tt-ended.is-shown,
.rv-stage svg .tt-kept.is-shown {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .tt-swap,
  .tt-swap.is-new.is-here,
  .rv-stage svg .tt-ended,
  .rv-stage svg .tt-kept {
    transition: none;
  }
}
</style>
