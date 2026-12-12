<script setup lang="ts">
/**
 * Two worlds, one screen: the empty server answer and the answer whose field is spelled
 * `in_stock` both pass through the same filter and end on the same screen. Each answer and each
 * screen is the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { EMPTY, EMPTY_EVENT, RENAMED, RENAMED_EVENT, screenOf } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const SERVER = { y: 14, width: 262, height: 112 };
const LEFT_X = 14;
const RIGHT_X = 640 - 14 - SERVER.width;
const FILTER = { x: 150, y: 170, width: 340, height: 34 };
const BROWSER = { x: 170, y: 246, width: 300, height: 100 };
const HEIGHT = BROWSER.y + BROWSER.height + 6;

const emptyAnswer = JSON.stringify(EMPTY_EVENT.action.payload);
const products = RENAMED_EVENT.action.payload;
const screens = screenOf(RENAMED);
const sameScreens = JSON.stringify(screenOf(EMPTY)) === JSON.stringify(screens);

const leftWire = `M${LEFT_X + SERVER.width / 2} ${SERVER.y + SERVER.height} C${LEFT_X + SERVER.width / 2} 150 ${FILTER.x + 70} 150 ${FILTER.x + 70} ${FILTER.y}`;
const rightWire = `M${RIGHT_X + SERVER.width / 2} ${SERVER.y + SERVER.height} C${RIGHT_X + SERVER.width / 2} 150 ${FILTER.x + FILTER.width - 70} 150 ${FILTER.x + FILTER.width - 70} ${FILTER.y}`;
const downWire = `M320 ${FILTER.y + FILTER.height} V${BROWSER.y}`;

function sideState(step: number, side: 0 | 1): 'is-on' | 'is-off' | '' {
  if (step === 2) return 'is-on';
  return step === side ? 'is-on' : 'is-off';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" :viewBox="`0 0 640 ${HEIGHT}`" role="img" :aria-label="data.alt">
        <VisualWire :d="leftWire" :state="step !== 1 ? 'lit' : 'dim'" :pulse="step === 0" :beat="step" />
        <VisualWire :d="rightWire" :state="step !== 0 ? 'lit' : 'dim'" :pulse="step === 1" :beat="step" />
        <VisualWire :d="downWire" state="lit" :pulse="step < 2" :beat="step" :delay="900" />

        <g class="tw-side" :class="sideState(step, 0)">
          <rect class="tw-box" :x="LEFT_X" :y="SERVER.y" :width="SERVER.width" :height="SERVER.height" rx="12" />
          <text class="rc-row-label" :x="LEFT_X + 16" :y="SERVER.y + 24">server answers</text>
          <text class="tw-empty" :x="LEFT_X + SERVER.width / 2" :y="SERVER.y + 78" text-anchor="middle">{{ emptyAnswer }}</text>
        </g>

        <g class="tw-side" :class="sideState(step, 1)">
          <rect class="tw-box" :x="RIGHT_X" :y="SERVER.y" :width="SERVER.width" :height="SERVER.height" rx="12" />
          <text class="rc-row-label" :x="RIGHT_X + 16" :y="SERVER.y + 24">server answers</text>
          <g v-for="(product, index) in products" :key="product.id">
 <text class="tw-product" :class="{ 'is-dropped': step >= 1 }" :x="RIGHT_X + 16" :y="SERVER.y + 50 + index * 21">{{ product.name }}</text>
            <text class="tw-field" :x="RIGHT_X + SERVER.width - 16" :y="SERVER.y + 50 + index * 21" text-anchor="end">in_stock: {{ product.in_stock }}</text>
            <line
              class="tw-strike rc-fade"
              :class="{ 'is-shown': step >= 1 }"
              :x1="RIGHT_X + 12"
              :x2="RIGHT_X + 16 + product.name.length * 7.2"
              :y1="SERVER.y + 46 + index * 21"
              :y2="SERVER.y + 46 + index * 21"
              :style="{ transitionDelay: step === 1 ? `${600 + index * 220}ms` : '0ms' }"
            />
          </g>
        </g>

        <g class="tw-filter">
          <rect :x="FILTER.x" :y="FILTER.y" :width="FILTER.width" :height="FILTER.height" rx="8" />
          <text :x="FILTER.x + FILTER.width / 2" :y="FILTER.y + 22" text-anchor="middle">
            .filter((product) => product.<tspan class="tw-name">inStock</tspan>)
          </text>
        </g>

        <g class="tw-browser" :class="{ 'is-same': step === 2 && sameScreens }">
          <rect class="tw-box" :x="BROWSER.x" :y="BROWSER.y" :width="BROWSER.width" :height="BROWSER.height" rx="10" />
          <line class="tw-bar" :x1="BROWSER.x" :x2="BROWSER.x + BROWSER.width" :y1="BROWSER.y + 22" :y2="BROWSER.y + 22" />
          <circle v-for="dot in 3" :key="dot" class="tw-dot" :cx="BROWSER.x + 6 + dot * 10" :cy="BROWSER.y + 11" r="3" />
          <text
            v-for="(line, index) in screens"
            :key="index"
            class="tw-screen"
            :class="{ 'is-last': index === screens.length - 1 }"
            :x="BROWSER.x + 16"
            :y="BROWSER.y + 44 + index * 20"
          >
            {{ line }}
          </text>
          <text class="rc-note rc-fade" :class="{ 'is-shown': step === 2 }" :x="BROWSER.x + BROWSER.width + 12" :y="BROWSER.y + 52">
            the same lines,
          </text>
          <text class="rc-note rc-fade" :class="{ 'is-shown': step === 2 }" :x="BROWSER.x + BROWSER.width + 12" :y="BROWSER.y + 68">
            in both runs
          </text>
        </g>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.tw-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.tw-side {
  transition: opacity 0.45s ease;
}

.tw-side.is-off {
  opacity: 0.3;
}

.tw-side.is-on .tw-box {
  stroke: var(--rs-text-muted);
}

.rc-chart .tw-empty {
  font-size: 30px;
  font-weight: 600;
  fill: var(--rs-text);
}

.tw-product {
  font-size: 11.5px;
  fill: var(--rs-text);
}

.tw-field {
  font-size: 11.5px;
  fill: var(--rs-orange-deep);
}

.tw-strike {
  stroke: var(--rs-orange);
  stroke-width: 1.4;
}

.tw-product.is-dropped {
  fill: var(--rs-text-faint);
}

.tw-filter rect {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.tw-filter text {
  font-size: 12.5px;
  fill: var(--rs-panel-text);
}

.tw-name {
  fill: var(--rs-panel-accent);
  font-weight: 600;
}

.tw-bar {
  stroke: var(--rs-border);
}

.tw-dot {
  fill: var(--rs-border-strong);
}

.tw-screen {
  font-size: 12px;
  fill: var(--rs-text-faint);
}

.tw-screen.is-last {
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.tw-browser.is-same .tw-box {
  stroke: var(--rs-orange);
  stroke-width: 2;
}

.tw-browser.is-same .tw-screen.is-last {
  fill: var(--rs-orange-deep);
}
</style>
