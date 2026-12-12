<script setup lang="ts">
/**
 * What `get_state` returned at the end of the run, as three panels: the cart (right), the cache
 * (right, each answer under its own key) and the UI store (wrong: the shipping for one item). A
 * dotted arc joins the UI store's shipping to the cache entry it was copied from.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { shown } from '../capture.ts';
import { WIDTH } from './chart.ts';
import { ITEMS, SHOWN_SHIPPING, STATE } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const PANEL_WIDTH = 196;
const PANEL_TOP = 46;
const PANEL_HEIGHT = 196;
const HEIGHT = PANEL_TOP + PANEL_HEIGHT + 6;
const panelX = (index: number) => index * (PANEL_WIDTH + 26);

const queryValue = (key: number) => STATE.values[`["Queries [\\"shipping\\",${key}]"].data`];
const ui = STATE.values.Ui as { step: string; shipping: unknown };

interface Row {
  key: string;
  value: string;
  /** The value the story is about: drawn orange once it is named. */
  isWrong?: boolean;
  isSource?: boolean;
}

const PANELS: Array<{ name: string; library: string; rows: Row[]; isRight: boolean; verdict: string }> = [
  {
    name: 'Cart',
    library: 'Zustand',
    rows: [
      { key: 'items[0]', value: shown(ITEMS[0]) },
      { key: 'items[1]', value: shown(ITEMS[1]) },
    ],
    isRight: true,
    verdict: `right: ${ITEMS.length} items`,
  },
  {
    name: 'Queries',
    library: 'TanStack Query',
    rows: [
      { key: '["shipping",1].data', value: shown(queryValue(1)), isSource: true },
      { key: '["shipping",2].data', value: shown(queryValue(2)) },
    ],
    isRight: true,
    verdict: 'right: each under its key',
  },
  {
    name: 'Ui',
    library: 'Zustand',
    rows: [
      { key: 'step', value: shown(ui.step) },
      { key: 'shipping', value: shown(SHOWN_SHIPPING), isWrong: true },
    ],
    isRight: false,
    verdict: `wrong: for ${SHOWN_SHIPPING.count} item`,
  },
];

const rowY = (row: number) => PANEL_TOP + 72 + row * 46;
/** The arc over the panels: from the UI store's shipping up and over to the cache entry it matches. */
const arcFrom = { x: panelX(2) + 40, y: PANEL_TOP };
const arcTo = { x: panelX(1) + PANEL_WIDTH - 40, y: PANEL_TOP };
const arc = `M${arcFrom.x} ${arcFrom.y} C${arcFrom.x} ${arcFrom.y - 36} ${arcTo.x} ${arcTo.y - 36} ${arcTo.x} ${arcTo.y}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" role="img" :aria-label="data.alt">
        <g
          v-for="(panel, index) in PANELS"
          :key="panel.name"
          class="ts-panel"
          :class="{ 'is-wrong': !panel.isRight && step >= 1 }"
          :style="{ transitionDelay: step === 0 ? `${index * 140}ms` : '0ms' }"
        >
          <rect class="ts-box" :x="panelX(index) + 0.5" :y="PANEL_TOP" :width="PANEL_WIDTH - 1" :height="PANEL_HEIGHT" rx="12" />
          <text class="ts-name" :x="panelX(index) + 16" :y="PANEL_TOP + 27">{{ panel.name }}</text>
          <text class="ts-library" :x="panelX(index) + PANEL_WIDTH - 16" :y="PANEL_TOP + 27" text-anchor="end">{{ panel.library }}</text>
          <line class="ts-rule" :x1="panelX(index)" :x2="panelX(index) + PANEL_WIDTH" :y1="PANEL_TOP + 42" :y2="PANEL_TOP + 42" />
          <g v-for="(row, rowIndex) in panel.rows" :key="row.key">
            <text class="ts-key" :x="panelX(index) + 16" :y="rowY(rowIndex)">{{ row.key }}</text>
            <text
              class="ts-value"
              :class="{ 'is-orange': (row.isWrong && step >= 1) || (row.isSource && step >= 2) }"
              :x="panelX(index) + 16"
              :y="rowY(rowIndex) + 18"
            >
              {{ row.value }}
            </text>
          </g>
          <g class="rc-pill rc-fade" :class="[panel.isRight ? 'is-right' : 'is-wrong', { 'is-shown': step >= 1 }]">
            <rect :x="panelX(index) + 12" :y="PANEL_TOP + PANEL_HEIGHT - 38" :width="PANEL_WIDTH - 24" height="24" rx="12" />
            <text :x="panelX(index) + PANEL_WIDTH / 2" :y="PANEL_TOP + PANEL_HEIGHT - 22" text-anchor="middle">{{ panel.verdict }}</text>
          </g>
        </g>
        <g class="rc-fade" :class="{ 'is-shown': step >= 2 }">
          <path class="rc-link is-dotted" :d="arc" />
          <path class="rc-link" :d="`M${arcTo.x - 5} ${arcTo.y - 8} L${arcTo.x} ${arcTo.y - 1} L${arcTo.x + 5} ${arcTo.y - 8}`" />
          <text class="rc-note is-orange" :x="(arcFrom.x + arcTo.x) / 2" :y="PANEL_TOP - 30" text-anchor="middle">same value</text>
        </g>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./chart.css"></style>

<style scoped>
.ts-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.35s ease,
    fill 0.35s ease;
}

.ts-panel.is-wrong .ts-box {
  stroke: var(--rs-orange);
}

.ts-rule {
  stroke: var(--rs-border);
}

.rc-chart .ts-name {
  font-family: var(--rs-font-body);
  font-size: 14px;
  font-weight: 600;
  fill: var(--rs-text);
}

.ts-library {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.ts-key {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.ts-value {
  font-size: 12px;
  font-weight: 600;
  fill: var(--rs-text);
  transition: fill 0.35s ease;
}

.ts-value.is-orange {
  fill: var(--rs-orange-deep);
}
</style>
