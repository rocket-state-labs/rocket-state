<script setup lang="ts">
/**
 * Same events, different screen: the run before the patch and the run after it, each with the one
 * event that touched the tick, the test's result and the total the page showed; between them the
 * patch, the dependency it adds. Every value is the capture's or the recipe's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import fix from './captured/fix.diff?raw';
import { EXPRESS, EXPRESS_FIXED, FIXED_TOTALS, TOTALS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** The dependency array on each side of the patch: `[subtotal]`, `[subtotal, order.express]`. */
const dependencies = fix
  .split('\n')
  .filter((line) => /^[-+]/.test(line))
  .map((line) => /(\[[^\]]*\])\);\s*$/.exec(line)?.[1] ?? '');

const changeOf = (event: typeof EXPRESS) => {
  const change = (event.changes ?? [])[0];
  return `${change?.path} ${String(change?.before)} → ${String(change?.after)}`;
};

const ROWS = [
  {
    label: 'before',
    event: EXPRESS,
    test: ['node --test: 1 failed', `'${TOTALS.after}' !== '${FIXED_TOTALS.after}'`],
    isPass: false,
    total: TOTALS.after,
    y: 18,
  },
  { label: 'after', event: EXPRESS_FIXED, test: ['node --test: 1 passed', ''], isPass: true, total: FIXED_TOTALS.after, y: 150 },
];
const ROW_HEIGHT = 66;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" viewBox="0 0 640 244" role="img" :aria-label="data.alt">
        <g
          v-for="(row, index) in ROWS"
          :key="row.label"
          class="ba-row"
          :class="{ 'is-waiting': index === 1 && step < 2 }"
        >
          <text class="ba-label" x="0" :y="row.y + 37">{{ row.label }}</text>
          <rect class="ba-event" x="64" :y="row.y" width="204" :height="ROW_HEIGHT" rx="10" :class="{ 'is-same': step === 2 }" />
          <text class="ba-event-name" x="78" :y="row.y + 27">{{ row.event.action?.type }}</text>
          <text class="ba-event-change" x="78" :y="row.y + 48">{{ changeOf(row.event) }}</text>
          <rect class="ba-test" :class="row.isPass ? 'is-pass' : 'is-fail'" x="280" :y="row.y" width="232" :height="ROW_HEIGHT" rx="10" />
          <text class="ba-test-line" :class="row.isPass ? 'is-pass' : 'is-fail'" x="294" :y="row.y + (row.test[1] ? 27 : 38)">{{ row.test[0] }}</text>
          <text class="ba-test-detail" x="294" :y="row.y + 48">{{ row.test[1] }}</text>
          <rect class="ba-page" :class="row.isPass ? 'is-pass' : 'is-fail'" x="524" :y="row.y" width="116" :height="ROW_HEIGHT" rx="10" />
          <text class="ba-page-label" x="582" :y="row.y + 22" text-anchor="middle">page</text>
          <text class="ba-total" :class="row.isPass ? 'is-pass' : 'is-fail'" x="582" :y="row.y + 48" text-anchor="middle">{{ row.total }}</text>
        </g>
        <g class="ba-diff rc-fade" :class="{ 'is-shown': step >= 1 }">
          <rect x="64" y="99" width="448" height="36" rx="18" />
          <text x="288" y="122" text-anchor="middle">
            <tspan class="ba-minus">{{ dependencies[0] }}</tspan> → <tspan class="ba-plus">{{ dependencies[1] }}</tspan>
          </text>
        </g>
        <text class="ba-same rc-fade" :class="{ 'is-shown': step === 2 }" x="166" y="236" text-anchor="middle">the same event in both runs</text>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rc-chart {
  display: block;
  width: 100%;
  height: auto;
  min-width: 560px;
}

.rc-chart text {
  font-family: var(--rs-font-mono);
}

.rc-scroll {
  overflow-x: auto;
}

.rc-source {
  margin: 10px 0 0;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--rs-text-faint);
  text-align: center;
}

.rc-fade {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.rc-fade.is-shown {
  opacity: 1;
}

.ba-row {
  transition: opacity 0.45s ease;
}

.ba-row.is-waiting {
  opacity: 0.22;
}

.ba-label {
  font-size: 10.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.ba-event {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.ba-event.is-same {
  stroke: var(--rs-text);
  stroke-width: 1.6;
}

.ba-event-name {
  font-size: 12px;
  font-weight: 600;
  fill: var(--rs-text);
}

.ba-event-change {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.ba-test {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.ba-test-line {
  font-size: 12px;
  font-weight: 600;
}

.ba-test-line.is-fail {
  fill: var(--rs-orange-light);
}

.ba-test-line.is-pass {
  fill: var(--rs-green-light);
}

.ba-test-detail {
  font-size: 10px;
  fill: var(--rs-panel-text);
}

.ba-page.is-fail {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.ba-page.is-pass {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.ba-page-label {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.rc-chart .ba-total {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
}

.ba-total.is-fail {
  fill: var(--rs-orange-deep);
}

.ba-total.is-pass {
  fill: var(--rs-green-deep);
}

.ba-diff rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 3;
}

.ba-diff text {
  font-size: 12px;
  fill: var(--rs-text-muted);
}

.ba-minus {
  fill: var(--rs-text-faint);
  text-decoration: line-through;
}

.ba-plus {
  fill: var(--rs-text);
  font-weight: 600;
}

.ba-same {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .rc-chart * {
    transition: none !important;
  }
}
</style>
