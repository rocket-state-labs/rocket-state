<script setup lang="ts">
/**
 * The sample's own drawing, which no kind of the kit makes: three lights that come on one per
 * step. An article's drawing is a component like this one in its folder, in `StepFrame`, with the
 * steps its visual's data give.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 80" role="img" :aria-label="data.alt">
      <circle
        v-for="light in 3"
        :key="light"
        class="sample-light"
        :class="{ 'is-on': light <= step + 1 }"
        :cx="120 + (light - 1) * 200"
        cy="40"
        r="18"
      />
    </svg>
  </StepFrame>
</template>

<style scoped>
.sample-light {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  stroke-width: 2;
  transition: fill 0.4s ease;
}

.sample-light.is-on {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

@media (prefers-reduced-motion: reduce) {
  .sample-light {
    transition: none;
  }
}
</style>
