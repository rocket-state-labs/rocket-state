<script setup lang="ts">
/**
 * Who talks to whom, in steps: the parties in three columns (the app, what runs on the reader's
 * machine, the agent), and the links between them drawn one at a time, a signal running down the
 * newest. A link that is not there is drawn dashed and struck through. Parties are the tiles and
 * links the wires of the docs' other drawings (`components/visual/`), so it reads as the site.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../components/StepFrame.vue';
import VisualNode from '../../components/visual/VisualNode.vue';
import VisualWire from '../../components/visual/VisualWire.vue';
import type { FlowData, FlowLink } from './types.ts';

const props = defineProps<{ data: FlowData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const WIDTH = 640;
const TILE_WIDTH = 150;
const TILE_HEIGHT = 46;
const COLUMN_X = [0, (WIDTH - TILE_WIDTH) / 2, WIDTH - TILE_WIDTH];
const ROW_Y = [66, 196];

const height = computed(() => ROW_Y[Math.max(...props.data.parties.map((party) => party.row))] + TILE_HEIGHT + 34);

function boxOf(id: string): { x: number; y: number } {
  const party = props.data.parties.find((candidate) => candidate.id === id);
  if (party === undefined) throw new Error(`A link names "${id}", which is no party of the drawing`);
  return { x: COLUMN_X[party.column], y: ROW_Y[party.row] };
}

/** A link leaves the side of its tile that faces the other, and bends once when they are on different rows. */
function pathOf(link: FlowLink): string {
  const from = boxOf(link.from);
  const to = boxOf(link.to);
  const goesRight = to.x > from.x;
  const startX = goesRight ? from.x + TILE_WIDTH : from.x;
  const endX = goesRight ? to.x : to.x + TILE_WIDTH;
  const startY = from.y + TILE_HEIGHT / 2;
  const endY = to.y + TILE_HEIGHT / 2;
  if (startY === endY) return `M${startX} ${startY} L${endX} ${endY}`;
  const middleX = (startX + endX) / 2;
  return `M${startX} ${startY} C${middleX} ${startY} ${middleX} ${endY} ${endX} ${endY}`;
}

/**
 * Where a link's words go. Between two tiles of a row the gap is narrow, so the words sit over
 * the tiles' tops (and a link back, under their feet); a link between rows has them at its middle.
 */
function labelOf(link: FlowLink, index: number): { x: number; y: number } {
  const from = boxOf(link.from);
  const to = boxOf(link.to);
  const middleX = (from.x + to.x) / 2 + TILE_WIDTH / 2;
  if (from.y !== to.y) return { x: middleX, y: (from.y + to.y) / 2 + TILE_HEIGHT / 2 - 8 };
  const isReturn = props.data.links.slice(0, index).some((other) => other.from === link.to && other.to === link.from);
  return { x: middleX, y: isReturn ? from.y + TILE_HEIGHT + 18 : from.y - 10 };
}

function wireState(step: number, index: number): 'idle' | 'lit' | 'dim' {
  const shown = props.data.steps[step].links;
  if (index >= shown) return 'dim';
  return index === shown - 1 ? 'lit' : 'idle';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="bv-flow" :viewBox="`0 0 ${WIDTH} ${height}`" role="img" :aria-label="data.alt">
      <text v-for="(heading, column) in data.columns" :key="heading" class="bv-flow-heading" :x="COLUMN_X[column] + TILE_WIDTH / 2" y="18" text-anchor="middle">{{ heading }}</text>
      <g
        v-for="(link, index) in data.links"
        :key="`${link.from}-${link.to}`"
        class="bv-flow-link"
        :class="{ 'is-shown': index < data.steps[step].links, 'is-absent': link.isAbsent === true }"
      >
        <VisualWire :d="pathOf(link)" :state="wireState(step, index)" :pulse="index === data.steps[step].links - 1 && link.isAbsent !== true" :beat="step" />
        <text class="bv-flow-label" :x="labelOf(link, index).x" :y="labelOf(link, index).y" text-anchor="middle">{{ link.label }}</text>
      </g>
      <VisualNode
        v-for="party in data.parties"
        :key="party.id"
        :x="COLUMN_X[party.column]"
        :y="ROW_Y[party.row]"
        :width="TILE_WIDTH"
        :height="TILE_HEIGHT"
        :label="party.detail ?? ''"
        :value="party.label"
        :state="party.isOurs ? 'lit' : 'idle'"
      />
    </svg>
  </StepFrame>
</template>
