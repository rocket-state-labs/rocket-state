<script setup lang="ts">
/**
 * Which hooks an agent can read: a tree of the checkout's two components with their hooks as
 * chips. The labelled ones (the capture's four labels) take an orange outline and an `identify`
 * tag, then a wire to the server; the unlabelled ones stay grey. Conceptual: the grey hooks stand
 * for any hook left without a label.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { BUG, firstStatusOf } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LABELS = firstStatusOf(BUG).labels;
const sourceOf = (label: string) => LABELS.find((candidate) => candidate.label === label)?.source ?? 'useState';

interface Chip {
  hook: string;
  label?: string;
  depth: number;
}

/** The tree, top to bottom: Checkout's hooks, then CouponForm and its hooks. */
const ROWS: Array<Chip | { component: string; depth: number }> = [
  { component: 'Checkout', depth: 0 },
  { hook: sourceOf('Cart'), label: 'Cart', depth: 1 },
  { hook: sourceOf('Coupon'), label: 'Coupon', depth: 1 },
  { hook: sourceOf('Total'), label: 'Total', depth: 1 },
  { hook: 'useRef', depth: 1 },
  { component: 'CouponForm', depth: 1 },
  { hook: sourceOf('Coupon draft'), label: 'Coupon draft', depth: 2 },
  { hook: 'useContext', depth: 2 },
  { hook: 'useState', depth: 2 },
];

const ROW = 30;
const TOP = 14;
const INDENT = 26;
const CHIP_WIDTH = 256;
const SERVER = { x: 452, y: 70, width: 176, height: 152 };

const placed = ROWS.map((row, index) => ({ ...row, x: 14 + row.depth * INDENT, y: TOP + index * ROW }));
const chips = placed.filter((row): row is Chip & { x: number; y: number } => 'hook' in row);
const components = placed.filter((row): row is { component: string; depth: number; x: number; y: number } => 'component' in row);
const labelled = chips.filter((chip) => chip.label !== undefined);

/** The wire from a labelled chip's right edge to the server's left side. */
function wireOf(chip: { x: number; y: number }, index: number): string {
  const fromX = chip.x + CHIP_WIDTH;
  const fromY = chip.y + 12;
  const toY = SERVER.y + 44 + index * 24;
  const middle = (fromX + SERVER.x) / 2;
  return `M${fromX} ${fromY} C${middle} ${fromY} ${middle} ${toY} ${SERVER.x} ${toY}`;
}

/** The tree's lines: from each component down the left of its children. */
function childrenOf(parentIndex: number): typeof placed {
  const parent = placed[parentIndex];
  const children: typeof placed = [];
  for (let next = parentIndex + 1; next < placed.length && placed[next].depth > parent.depth; next += 1) {
    if (placed[next].depth === parent.depth + 1) children.push(placed[next]);
  }
  return children;
}

const branches = components.map((component) => {
  const children = childrenOf(placed.indexOf(component));
  const last = children[children.length - 1];
  return {
    x: component.x + 10,
    top: component.y + 24,
    bottom: last.y + 12,
    stubs: children.map((child) => ({ y: child.y + 12, to: child.x })),
  };
});
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 286" role="img" :aria-label="data.alt" class="hc-drawing">
      <g class="hc-branches">
        <g v-for="branch in branches" :key="branch.x + branch.top">
          <line :x1="branch.x" :x2="branch.x" :y1="branch.top" :y2="branch.bottom" />
          <line v-for="stub in branch.stubs" :key="stub.y" :x1="branch.x" :x2="stub.to" :y1="stub.y" :y2="stub.y" />
        </g>
      </g>

      <VisualWire
        v-for="(chip, index) in labelled"
        :key="`wire-${chip.label}`"
        :d="wireOf(chip, index)"
        :state="step === 2 ? 'lit' : 'dim'"
        :pulse="step === 2"
        :beat="step"
        :delay="index * 140"
        class="hc-wire"
        :class="{ 'is-shown': step === 2 }"
      />

      <g v-for="component in components" :key="component.component" class="hc-component">
        <rect :x="component.x" :y="component.y" width="128" height="24" rx="6" />
        <text :x="component.x + 12" :y="component.y + 16">&lt;{{ component.component }}&gt;</text>
      </g>

      <g
        v-for="(chip, index) in chips"
        :key="`${chip.hook}-${index}`"
        class="hc-chip"
        :class="{ 'is-labelled': chip.label !== undefined && step >= 1 }"
        :style="{ '--hc-order': labelled.indexOf(chip) }"
      >
        <rect :x="chip.x" :y="chip.y" :width="CHIP_WIDTH" height="24" rx="12" />
        <text :x="chip.x + 14" :y="chip.y + 16"
          ><tspan class="hc-hook">{{ chip.hook }}</tspan
          ><tspan v-if="chip.label" class="hc-label" dx="8">"{{ chip.label }}"</tspan
          ><tspan v-else class="hc-none" dx="8">no label</tspan></text
        >
        <g v-if="chip.label" class="hc-tag">
          <rect :x="chip.x + CHIP_WIDTH - 72" :y="chip.y + 4" width="64" height="16" rx="8" />
          <text :x="chip.x + CHIP_WIDTH - 40" :y="chip.y + 15.5" text-anchor="middle">identify</text>
        </g>
      </g>

      <g class="hc-server" :class="{ 'is-lit': step === 2 }">
        <rect :x="SERVER.x" :y="SERVER.y" :width="SERVER.width" :height="SERVER.height" rx="10" />
        <text class="hc-server-name" :x="SERVER.x + 14" :y="SERVER.y + 22">rocket-state mcp</text>
        <text
          v-for="(label, index) in LABELS"
          :key="label.label"
          class="hc-server-label"
          :x="SERVER.x + 14"
          :y="SERVER.y + 48 + index * 24"
          :style="{ '--hc-order': index }"
        >{{ label.label }}</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.hc-branches line {
  stroke: var(--rs-border-strong);
  stroke-width: 1.2;
}

.hc-component rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.rv-stage svg .hc-component text {
  font-size: 11.5px;
  font-weight: 600;
  fill: var(--rs-text);
}

.hc-chip rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.4s ease,
    fill 0.4s ease;
  transition-delay: calc(var(--hc-order) * 160ms);
}

.rv-stage svg .hc-chip text {
  font-size: 11px;
}

.rv-stage svg .hc-chip .hc-hook {
  fill: var(--rs-text-muted);
}

.rv-stage svg .hc-chip .hc-label {
  fill: var(--rs-text-faint);
}

.rv-stage svg .hc-chip .hc-none {
  fill: var(--rs-text-ghost);
  font-style: italic;
}

.hc-chip.is-labelled rect {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
}

.rv-stage svg .hc-chip.is-labelled .hc-hook {
  fill: var(--rs-text);
}

.rv-stage svg .hc-chip.is-labelled .hc-label {
  fill: var(--rs-orange-deep);
  font-weight: 600;
}

.hc-tag {
  opacity: 0;
  transition: opacity 0.35s ease;
  transition-delay: calc(var(--hc-order) * 160ms + 120ms);
}

.hc-chip.is-labelled .hc-tag {
  opacity: 1;
}

.hc-tag rect {
  fill: var(--rs-orange);
  stroke: none;
}

.rv-stage svg .hc-tag text {
  font-size: 9.5px;
  font-weight: 600;
  fill: #16181c;
}

.hc-wire {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.hc-wire.is-shown {
  opacity: 1;
}

.hc-server rect {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
  transition:
    stroke 0.4s ease,
    filter 0.4s ease;
}

.hc-server.is-lit rect {
  stroke: var(--rs-orange);
  filter: drop-shadow(0 0 6px rgba(246, 130, 31, 0.35));
}

.rv-stage svg .hc-server-name {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-panel-label);
}

.rv-stage svg .hc-server-label {
  font-size: 12px;
  fill: var(--rs-panel-bright);
  opacity: 0;
  transition: opacity 0.35s ease;
  transition-delay: calc(var(--hc-order) * 140ms + 300ms);
}

.rv-stage svg .hc-server.is-lit .hc-server-label {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .hc-chip rect,
  .hc-tag,
  .hc-wire,
  .hc-server rect,
  .rv-stage svg .hc-server-label {
    transition: none;
  }
}
</style>
