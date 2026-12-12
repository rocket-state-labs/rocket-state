<script setup lang="ts">
/**
 * Adoption in three steps, three panels side by side: a reporter on each store and one switch;
 * a client connected, which lists the stores; a pod for a new feature, which joins the same list.
 * The lists are what `status` returned in one run, before any write and after both clicks. Each
 * step adds what it adds and removes nothing; a step only shows or lights what is already in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { LISTED_FIRST, LISTED_LAST, type Listed } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const PANEL_WIDTH = 200;
const PANEL_GAP = 20;
const PANEL_TOP = 8;
const PANEL_HEIGHT = 286;

/** The stores the app has today, as the server listed them before any write. */
const STORES: Listed[] = LISTED_FIRST;
/** What the last `status` added: the pod. */
const ADDED: Listed[] = LISTED_LAST.filter((listed) => !STORES.some((store) => store.label === listed.label));

const PANELS = [
  { number: 1, name: 'Reporters', shownFrom: 0, tabsFrom: 1, list: [] as Listed[], pod: false, switchFrom: 1 },
  { number: 2, name: 'A client', shownFrom: 2, tabsFrom: 2, list: STORES, pod: false, switchFrom: 2 },
  { number: 3, name: 'A pod, optional', shownFrom: 3, tabsFrom: 3, list: LISTED_LAST, pod: true, switchFrom: 3 },
];

const panelX = (index: number) => index * (PANEL_WIDTH + PANEL_GAP);
const isAdded = (listed: Listed) => ADDED.some((added) => added.label === listed.label);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="keep-steps" viewBox="0 0 640 300" role="img" :aria-label="data.alt">
      <g
        v-for="(panel, index) in PANELS"
        :key="panel.number"
        class="keep-panel"
        :class="{ 'is-shown': step >= panel.shownFrom, 'is-current': step === panel.shownFrom || (index === 0 && step === 1) }"
      >
        <rect :x="panelX(index)" :y="PANEL_TOP" :width="PANEL_WIDTH" :height="PANEL_HEIGHT" rx="12" class="keep-panel-box" />
        <text :x="panelX(index) + 16" :y="PANEL_TOP + 26" class="keep-panel-number">Step {{ panel.number }}</text>
        <text :x="panelX(index) + 16" :y="PANEL_TOP + 46" class="keep-panel-name">{{ panel.name }}</text>

        <!-- The app's two stores, and the reporter on each -->
        <g v-for="(store, storeIndex) in STORES" :key="store.label">
          <rect :x="panelX(index) + 16" :y="PANEL_TOP + 62 + storeIndex * 48" width="140" height="38" rx="8" class="keep-store" />
          <text :x="panelX(index) + 28" :y="PANEL_TOP + 86 + storeIndex * 48" class="keep-store-name">{{ store.label }}</text>
          <text :x="panelX(index) + 146" :y="PANEL_TOP + 86 + storeIndex * 48" text-anchor="end" class="keep-store-source">{{ store.source }}</text>
          <rect
            :x="panelX(index) + 155"
            :y="PANEL_TOP + 70 + storeIndex * 48"
            width="20"
            height="22"
            rx="5"
            class="keep-mini-tab"
            :class="{ 'is-on': step >= panel.tabsFrom }"
          />
        </g>

        <!-- The pod, in the third panel only -->
        <g v-if="panel.pod" class="keep-mini-pod" :class="{ 'is-on': step >= 3 }">
          <rect :x="panelX(index) + 16" :y="PANEL_TOP + 154" width="168" height="34" rx="8" />
          <text :x="panelX(index) + 28" :y="PANEL_TOP + 176" class="keep-store-name">{{ ADDED[0]?.label }}</text>
          <text :x="panelX(index) + 172" :y="PANEL_TOP + 176" text-anchor="end" class="keep-store-source">{{ ADDED[0]?.source }}</text>
        </g>

        <!-- The switch, in the first panel; what status lists, in the others -->
        <g v-if="panel.list.length === 0" class="keep-mini-switch" :class="{ 'is-on': step >= panel.switchFrom }">
          <rect :x="panelX(index) + 16" :y="PANEL_TOP + 200" width="168" :height="PANEL_HEIGHT - 212" rx="8" />
          <text :x="panelX(index) + 28" :y="PANEL_TOP + 220" class="keep-list-head">one switch</text>
          <text :x="panelX(index) + 28" :y="PANEL_TOP + 240" class="keep-list-line">development only</text>
        </g>
        <g v-else class="keep-list" :class="{ 'is-on': step >= panel.shownFrom }">
          <rect :x="panelX(index) + 16" :y="PANEL_TOP + 200" width="168" :height="PANEL_HEIGHT - 212" rx="8" />
          <text :x="panelX(index) + 28" :y="PANEL_TOP + 220" class="keep-list-head">status: labels</text>
          <text
            v-for="(listed, listedIndex) in panel.list"
            :key="listed.label"
            :x="panelX(index) + 28"
            :y="PANEL_TOP + 240 + listedIndex * 16"
            class="keep-list-line"
            :class="{ 'is-added': isAdded(listed) }"
          >
            {{ listed.label }} · {{ listed.source }}
          </text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.keep-panel {
  opacity: 0.25;
  transition: opacity 0.45s ease;
}

.keep-panel.is-shown {
  opacity: 1;
}

.keep-panel-box {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.3s ease;
}

.keep-panel.is-current .keep-panel-box {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.rv-stage svg .keep-panel-number {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-orange-deep);
}

.rv-stage svg .keep-panel-name {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
}

.keep-store {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.rv-stage svg .keep-store-name {
  font-size: 12px;
  font-weight: 600;
}

.rv-stage svg .keep-store-source {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.keep-mini-tab {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  opacity: 0;
  transition: opacity 0.45s ease;
}

.keep-mini-tab.is-on {
  opacity: 1;
}

.keep-mini-pod,
.keep-mini-switch,
.keep-list {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.keep-mini-pod.is-on,
.keep-mini-switch.is-on,
.keep-list.is-on {
  opacity: 1;
}

.keep-mini-pod rect {
  fill: var(--rs-paper);
  stroke: var(--rs-orange);
  stroke-dasharray: 5 4;
}

.keep-mini-switch rect,
.keep-list rect {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.rv-stage svg .keep-list-head {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-panel-label);
}

.rv-stage svg .keep-list-line {
  font-size: 11.5px;
  fill: var(--rs-panel-text);
}

.rv-stage svg .keep-list-line.is-added {
  fill: var(--rs-panel-accent);
}

@media (prefers-reduced-motion: reduce) {
  .keep-panel,
  .keep-panel-box,
  .keep-mini-tab,
  .keep-mini-pod,
  .keep-mini-switch,
  .keep-list {
    transition: none;
  }
}
</style>
