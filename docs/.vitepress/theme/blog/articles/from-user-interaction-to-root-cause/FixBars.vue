<script setup lang="ts">
/**
 * Red, then green: the same reproduction before and after the two-line fix. The old answer still
 * arrives after the fix, and stays in the cache; the test that settles the order by hand fails
 * before and passes after.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { axisEnd, finalTotal, shippingBar } from './chart.ts';
import ShippingBars, { type BarRow } from './ShippingBars.vue';
import { ARTICLE, FIXED, FIXED_STEPS, FACTS, FLIPPED_STEPS, STEPS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

// The same axis as the article's other comparison, so the two read alike
const to = axisEnd(Math.max(STEPS[STEPS.length - 1].offset, FLIPPED_STEPS[FLIPPED_STEPS.length - 1].offset), 800);
const oldAnswer = FIXED_STEPS.find((step) => step.action === 'success' && step.queryKey === '["shipping",1]');
const rows: BarRow[] = [
  {
    name: 'Before the fix',
    detail: 'checkout.mjs',
    segments: shippingBar(STEPS, to),
    total: finalTotal(ARTICLE),
    totalIsWrong: !STEPS[STEPS.length - 1].ruleHolds,
    chip: { text: `test fails: ${FACTS.testActual} !== ${FACTS.testExpected}`, isPass: false },
  },
  {
    name: 'After the fix',
    detail: 'fixed/checkout.mjs',
    segments: shippingBar(FIXED_STEPS, to),
    total: finalTotal(FIXED),
    totalIsWrong: !FIXED_STEPS[FIXED_STEPS.length - 1].ruleHolds,
    chip: { text: 'test passes', isPass: true },
    mark: oldAnswer === undefined ? undefined : { at: oldAnswer.offset, text: 'old answer: cached, not copied' },
  },
];
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <ShippingBars :rows="rows" :to="to" :alt="data.alt" :shown="step + 1" :is-focus="step >= 2" :chips="step + 1" />
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./chart.css"></style>
