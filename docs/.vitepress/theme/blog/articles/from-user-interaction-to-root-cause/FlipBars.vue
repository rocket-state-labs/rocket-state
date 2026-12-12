<script setup lang="ts">
/**
 * Change one thing: the shipping the page showed when the quote for one item is the slow one,
 * and when the quote for two items is. The wrong stretch moves with the order of the answers.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { axisEnd, finalTotal, shippingBar } from './chart.ts';
import ShippingBars, { type BarRow } from './ShippingBars.vue';
import { ARTICLE, FLIPPED, FLIPPED_STEPS, STEPS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const to = axisEnd(Math.max(STEPS[STEPS.length - 1].offset, FLIPPED_STEPS[FLIPPED_STEPS.length - 1].offset), 800);
const isRight = (steps: typeof STEPS) => steps[steps.length - 1].ruleHolds;
const rows: BarRow[] = [
  { name: 'One item slow', detail: 'the first run', segments: shippingBar(STEPS, to), total: finalTotal(ARTICLE), totalIsWrong: !isRight(STEPS) },
  {
    name: 'Two items slow',
    detail: 'nothing else changed',
    segments: shippingBar(FLIPPED_STEPS, to),
    total: finalTotal(FLIPPED),
    totalIsWrong: !isRight(FLIPPED_STEPS),
  },
];
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <ShippingBars :rows="rows" :to="to" :alt="data.alt" :shown="step + 1" :is-focus="step >= 2" :chips="0" />
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./chart.css"></style>
