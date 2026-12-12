<script setup lang="ts">
/**
 * What evidence cannot decide: the promotion's event (the total before and after, captured) beside
 * the two orders a discount could be taken in, and the rule, which only says which is right once
 * someone reads it. The rule is the constructed one written above the reducer in `promo-app.mjs`.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { inWords } from '../capture.ts';
import { BY_THE_RULE, PROMO_CHANGE, PROMO_EVENT } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const reducerOrder = Math.round((PROMO_CHANGE.before * 0.9 - 5) * 100) / 100;
const WAYS = [
  { text: '10% first, then 5 off', result: inWords(reducerOrder), isRule: false, y: 14 },
  { text: '5 off first, then 10%', result: inWords(BY_THE_RULE), isRule: true, y: 80 },
];
const WAY_X = 300;
const WAY_WIDTH = 340;
const HEIGHT = 236;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" :viewBox="`0 0 640 ${HEIGHT}`" role="img" :aria-label="data.alt">
        <rect class="pr-card" x="0.5" y="14" width="252" height="122" rx="12" />
        <text class="pr-head" x="16" y="38">{{ PROMO_EVENT.action?.type }}</text>
        <text class="pr-key" x="16" y="62">{{ PROMO_CHANGE.path }}</text>
        <text class="pr-total" x="16" y="112">
          {{ inWords(PROMO_CHANGE.before) }} → <tspan class="pr-after">{{ inWords(PROMO_CHANGE.after) }}</tspan>
        </text>
        <text class="rc-note" x="16" y="160">the event: exact, and captured</text>

        <text class="pr-question rc-fade" :class="{ 'is-shown': step === 1 }" :x="WAY_X - 24" y="84" text-anchor="middle">?</text>
        <g
          v-for="way in WAYS"
          :key="way.text"
          class="pr-way rc-fade"
          :class="{ 'is-shown': step >= 1, 'is-rule': step === 2 && way.isRule, 'is-quiet': step === 2 && !way.isRule }"
        >
          <rect :x="WAY_X" :y="way.y" :width="WAY_WIDTH" height="52" rx="10" />
          <text class="pr-way-text" :x="WAY_X + 16" :y="way.y + 31">{{ way.text }}</text>
          <text class="pr-way-result" :x="WAY_X + WAY_WIDTH - 16" :y="way.y + 33" text-anchor="end">{{ way.result }}</text>
        </g>

        <g class="pr-rule rc-fade" :class="{ 'is-shown': step === 2 }">
          <rect :x="WAY_X" y="152" :width="WAY_WIDTH" height="68" rx="10" />
          <text class="pr-rule-label" :x="WAY_X + 16" y="176">the rule, written for this article</text>
          <text class="pr-rule-text" :x="WAY_X + 16" y="200">take 5 off first, then 10%</text>
        </g>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.pr-card {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.pr-head {
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.pr-key {
  font-size: 11px;
  fill: var(--rs-text-faint);
}

.rc-chart .pr-total {
  font-family: var(--rs-font-display);
  font-size: 34px;
  font-weight: 600;
  fill: var(--rs-text);
}

.pr-after {
  fill: var(--rs-orange-deep);
}

.rc-chart .pr-question {
  font-family: var(--rs-font-display);
  font-size: 30px;
  fill: var(--rs-text-faint);
}

.pr-way rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.4s ease,
    fill 0.4s ease;
}

.pr-way-text {
  font-size: 12.5px;
  fill: var(--rs-text);
}

.rc-chart .pr-way-result {
  font-family: var(--rs-font-display);
  font-size: 22px;
  font-weight: 600;
  fill: var(--rs-text);
}

.pr-way.is-rule rect {
  fill: var(--rs-flash-soft);
  stroke: var(--rs-text);
  stroke-width: 2;
}

.pr-rule rect {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.pr-rule-label {
  font-size: 10px;
  fill: var(--rs-panel-label);
}

.pr-rule-text {
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-panel-accent);
}
</style>
