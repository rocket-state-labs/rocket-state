<script setup lang="ts">
/**
 * Inferred, observed, tested: three steps of evidence rising left to right, each with where the
 * cart example stands on it, and a fourth, dashed step that no tool fills. The values are the
 * capture's (two runs of one script); the frame is a sketch. A step only lights a part.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { INFERRED_TOTAL, WITH_COUPON, WITHOUT_COUPON, shown } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const WIDTH = 148;
const GAP = 16;
const BOTTOM = 262;
const HEIGHTS = [96, 140, 184, 228];
const xOf = (index: number) => index * (WIDTH + GAP);
const topOf = (index: number) => BOTTOM - HEIGHTS[index];

const before = shown(WITH_COUPON.totalChange.before);
const withCoupon = shown(WITH_COUPON.totalChange.after);
const withoutCoupon = shown(WITHOUT_COUPON.totalChange.after);
const percent = shown(WITH_COUPON.cart.percentOff);

function partClass(step: number, index: number): Record<string, boolean> {
  return { 'is-reached': step >= index, 'is-current': step === index };
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="el-ladder" viewBox="0 0 640 270" role="img" :aria-label="data.alt">
      <!-- 1 Inferred -->
      <g class="el-step" :class="partClass(step, 0)">
        <rect class="el-box is-inferred" :x="xOf(0)" :y="topOf(0)" :width="WIDTH" :height="HEIGHTS[0]" rx="10" />
        <text class="el-number" :x="xOf(0) + 14" :y="topOf(0) + 24">1</text>
        <text class="el-title" :x="xOf(0) + 32" :y="topOf(0) + 24">Inferred</text>
        <text class="el-code" :x="xOf(0) + 14" :y="topOf(0) + 54">total = {{ INFERRED_TOTAL }}</text>
        <text class="el-small" :x="xOf(0) + 14" :y="topOf(0) + 76">from the code</text>
      </g>

      <!-- 2 Observed -->
      <g class="el-step" :class="partClass(step, 1)">
        <rect class="el-box is-observed" :x="xOf(1)" :y="topOf(1)" :width="WIDTH" :height="HEIGHTS[1]" rx="10" />
        <text class="el-number" :x="xOf(1) + 14" :y="topOf(1) + 24">2</text>
        <text class="el-title" :x="xOf(1) + 32" :y="topOf(1) + 24">Observed</text>
        <text class="el-small" :x="xOf(1) + 14" :y="topOf(1) + 52">the event</text>
        <text class="el-code" :x="xOf(1) + 14" :y="topOf(1) + 70">total {{ before }} → {{ withCoupon }}</text>
        <text class="el-small" :x="xOf(1) + 14" :y="topOf(1) + 96">the snapshot</text>
        <text class="el-code" :x="xOf(1) + 14" :y="topOf(1) + 114">percentOff: {{ percent }}</text>
      </g>

      <!-- 3 Tested: two runs, one thing changed -->
      <g class="el-step" :class="partClass(step, 2)">
        <rect class="el-box is-tested" :x="xOf(2)" :y="topOf(2)" :width="WIDTH" :height="HEIGHTS[2]" rx="10" />
        <text class="el-number" :x="xOf(2) + 14" :y="topOf(2) + 24">3</text>
        <text class="el-title" :x="xOf(2) + 32" :y="topOf(2) + 24">Tested</text>
        <text class="el-small" :x="xOf(2) + 14" :y="topOf(2) + 56">saved coupon</text>
        <line class="el-run" :x1="xOf(2) + 14" :x2="xOf(2) + 100" :y1="topOf(2) + 74" :y2="topOf(2) + 74" />
        <text class="el-code" :x="xOf(2) + 108" :y="topOf(2) + 78">{{ withCoupon }}</text>
        <text class="el-small" :x="xOf(2) + 14" :y="topOf(2) + 108">no saved coupon</text>
        <line class="el-run is-changed" :x1="xOf(2) + 14" :x2="xOf(2) + 100" :y1="topOf(2) + 126" :y2="topOf(2) + 126" />
        <text class="el-code el-changed" :x="xOf(2) + 108" :y="topOf(2) + 130">{{ withoutCoupon }}</text>
        <text class="el-small" :x="xOf(2) + 14" :y="topOf(2) + 162">one thing changed</text>
      </g>

      <!-- 4 What no tool can decide -->
      <g class="el-step is-open" :class="partClass(step, 3)">
        <rect class="el-box is-dashed" :x="xOf(3)" :y="topOf(3)" :width="WIDTH" :height="HEIGHTS[3]" rx="10" />
        <text class="el-title" :x="xOf(3) + 14" :y="topOf(3) + 24">Decided by</text>
        <text class="el-title" :x="xOf(3) + 14" :y="topOf(3) + 42">the team</text>
        <text class="el-small" :x="xOf(3) + 14" :y="topOf(3) + 72">should a coupon</text>
        <text class="el-small" :x="xOf(3) + 14" :y="topOf(3) + 88">be restored?</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.el-step {
  opacity: 0.25;
  transition: opacity 0.45s ease;
}

.el-step.is-reached {
  opacity: 1;
}

.el-step.is-open.is-reached {
  opacity: 0.7;
}

.el-box {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.el-step.is-current .el-box.is-observed {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.el-step.is-current .el-box.is-inferred,
.el-step.is-current .el-box.is-tested {
  stroke: var(--rs-text);
  stroke-width: 1.5;
}

.el-box.is-dashed {
  fill: none;
  stroke-dasharray: 5 4;
}

.el-ladder .el-number {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 700;
  fill: var(--rs-orange);
}

.el-ladder .el-title {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
}

.el-ladder .el-small {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.el-ladder .el-code {
  font-size: 12px;
  fill: var(--rs-text);
}

.el-run {
  stroke: var(--rs-border-strong);
  stroke-width: 2;
  stroke-linecap: round;
}

.el-step.is-current .el-run.is-changed {
  stroke: var(--rs-orange);
}

.el-ladder .el-step.is-current .el-changed {
  fill: var(--rs-orange-deep);
  font-weight: 700;
}
</style>
