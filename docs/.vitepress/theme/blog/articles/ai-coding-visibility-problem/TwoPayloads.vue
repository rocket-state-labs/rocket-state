<script setup lang="ts">
/**
 * The two `fulfilled` events, one per run, as cards: the same action at the same moment with the
 * same changes, and two payloads. The second payload's `in_stock` is joined to the reducer's
 * `inStock`. Every value is the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { inWords } from '../capture.ts';
import { EMPTY_EVENT, RENAMED_EVENT } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const CARD_WIDTH = 430;
const LINE = 18;

interface Card {
  y: number;
  label: string;
  head: string;
  action: string;
  change: string;
  payload: Array<{ before: string; field?: string; after: string }>;
  height: number;
}

function cardOf(event: typeof EMPTY_EVENT, y: number, label: string): Card {
  const change = (event.changes ?? [])[0];
  const payload =
    event.action.payload.length === 0
      ? [{ before: '[]', after: '' }]
      : event.action.payload.map((product) => {
          const text = JSON.stringify(product);
          const at = text.indexOf('"in_stock"');
          return { before: text.slice(0, at), field: '"in_stock"', after: text.slice(at + '"in_stock"'.length) };
        });
  return {
    y,
    label,
    head: `id ${event.id} · ${inWords(event.msSinceSessionStart)} ms`,
    action: event.action.type,
    change: `${change.path}  ${JSON.stringify(change.before)} → ${JSON.stringify(change.after)}`,
    payload,
    height: 108 + payload.length * LINE,
  };
}

const first = cardOf(EMPTY_EVENT, 8, 'the server had nothing');
const second = cardOf(RENAMED_EVENT, first.y + first.height + 16, 'the server had products');
const CARDS = [first, second];
const HEIGHT = second.y + second.height + 8;

/** The reducer's line, at the right, and the arrow from the second payload's field to it. */
const CODE = { x: CARD_WIDTH + 34, y: second.y + 78, width: 640 - CARD_WIDTH - 34, height: 54 };
const fieldY = second.y + 104;
const arrow = `M${CARD_WIDTH - 40} ${fieldY - 4} C${CARD_WIDTH + 10} ${fieldY - 4} ${CODE.x - 30} ${CODE.y + CODE.height / 2} ${CODE.x - 2} ${CODE.y + CODE.height / 2}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" :viewBox="`0 0 640 ${HEIGHT}`" role="img" :aria-label="data.alt">
        <g v-for="card in CARDS" :key="card.label">
          <rect class="tp-card" x="0.5" :y="card.y" :width="CARD_WIDTH" :height="card.height" rx="12" />
          <text class="tp-head" x="16" :y="card.y + 22">{{ card.head }}</text>
          <text class="tp-label" :x="CARD_WIDTH - 16" :y="card.y + 22" text-anchor="end">{{ card.label }}</text>
          <text class="tp-action" x="16" :y="card.y + 46">{{ card.action }}</text>
          <rect class="tp-band rc-fade" :class="{ 'is-shown': step === 1 }" x="8" :y="card.y + 56" :width="CARD_WIDTH - 16" height="22" rx="5" />
          <text class="tp-key" x="16" :y="card.y + 71">changes</text>
          <text class="tp-change" :class="{ 'is-dim': step === 2 }" x="84" :y="card.y + 71">{{ card.change }}</text>
          <text class="tp-key" x="16" :y="card.y + 96">payload</text>
          <text
            v-for="(line, index) in card.payload"
            :key="index"
            class="tp-payload"
            :class="{ 'is-bright': step === 2 }"
            x="16"
            :y="card.y + 96 + (index + 1) * LINE"
          >
            {{ line.before }}<tspan v-if="line.field" class="tp-field" :class="{ 'is-orange': step === 2 }">{{ line.field }}</tspan>{{ line.after }}
          </text>
        </g>
        <text class="rc-note rc-fade" :class="{ 'is-shown': step === 1 }" :x="CARD_WIDTH + 16" :y="first.y + 71">same changes</text>
        <text class="rc-note rc-fade" :class="{ 'is-shown': step === 1 }" :x="CARD_WIDTH + 16" :y="second.y + 71">same changes</text>
        <g class="rc-fade" :class="{ 'is-shown': step === 2 }">
          <path class="rc-link" :d="arrow" />
          <path class="rc-link" :d="`M${CODE.x - 9} ${CODE.y + CODE.height / 2 - 5} L${CODE.x - 2} ${CODE.y + CODE.height / 2} L${CODE.x - 9} ${CODE.y + CODE.height / 2 + 5}`" />
          <rect class="tp-code" :x="CODE.x" :y="CODE.y" :width="CODE.width" :height="CODE.height" rx="8" />
          <text class="tp-code-label" :x="CODE.x + 12" :y="CODE.y + 20">the reducer reads</text>
          <text class="tp-code-text" :x="CODE.x + 12" :y="CODE.y + 40">product.<tspan class="tp-code-name">inStock</tspan></text>
        </g>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.tp-card {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.tp-head,
.tp-label {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.tp-action {
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.tp-key {
  font-size: 10.5px;
  letter-spacing: 0.06em;
  fill: var(--rs-text-faint);
}

.tp-change {
  font-size: 11.5px;
  fill: var(--rs-text);
  transition: opacity 0.4s ease;
}

.tp-change.is-dim {
  opacity: 0.4;
}

.tp-band {
  fill: var(--rs-flash-soft);
}

.tp-payload {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
  transition: fill 0.4s ease;
}

.tp-payload.is-bright {
  fill: var(--rs-text);
}

.tp-field {
  transition: fill 0.4s ease;
}

.tp-field.is-orange {
  fill: var(--rs-orange-deep);
  font-weight: 600;
}

.tp-code {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.tp-code-label {
  font-size: 10px;
  fill: var(--rs-panel-label);
}

.tp-code-text {
  font-size: 13px;
  fill: var(--rs-panel-text);
}

.tp-code-name {
  fill: var(--rs-panel-accent);
  font-weight: 600;
}
</style>
