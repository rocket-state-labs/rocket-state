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
const ROW_Y = [66, 196];
/** A tile's padding on each side, and its narrowest and widest. */
const TILE_PADDING = 12;
const NARROWEST_TILE = 150;
const WIDEST_TILE = 196;
/**
 * Character widths, so that the first frame, drawn on the server, is the final one: a tile's value
 * (the display face at 15.5px, semibold) runs about 8.1 units a character at most; its small upper
 * line, in spaced capitals at 9.5px, 6.6.
 */
const VALUE_CHARACTER = 8.1;
const DETAIL_CHARACTER = 6.6;
const DETAIL_LINE_HEIGHT = 11;

/**
 * Every tile of a drawing has one width: wide enough for its longest value, within bounds, so the
 * three columns keep their places. A small upper line longer than the tile wraps inside it, and
 * every tile grows by a line, so that the rows stay even.
 */
const tileWidth = computed(() => {
  const longestValue = Math.max(...props.data.parties.map((party) => party.label.length));
  return Math.min(WIDEST_TILE, Math.max(NARROWEST_TILE, Math.ceil(longestValue * VALUE_CHARACTER) + 2 * TILE_PADDING));
});
const columnX = computed(() => [0, (WIDTH - tileWidth.value) / 2, WIDTH - tileWidth.value]);

/** A tile's upper line, wrapped by words into lines that fit the tile. */
function detailLinesOf(detail: string | undefined, characters: number): string[] {
  if (detail === undefined || detail === '') return [];
  const lines: string[] = [];
  for (const word of detail.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= characters) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

const detailLines = computed(() => {
  const characters = Math.floor((tileWidth.value - 2 * TILE_PADDING) / DETAIL_CHARACTER);
  return new Map(props.data.parties.map((party) => [party.id, detailLinesOf(party.detail, characters)]));
});
const tileHeight = computed(() => 46 + (Math.max(1, ...[...detailLines.value.values()].map((lines) => lines.length)) - 1) * DETAIL_LINE_HEIGHT);

const height = computed(() => ROW_Y[Math.max(...props.data.parties.map((party) => party.row))] + tileHeight.value + 34);

function boxOf(id: string): { x: number; y: number } {
  const party = props.data.parties.find((candidate) => candidate.id === id);
  if (party === undefined) throw new Error(`A link names "${id}", which is no party of the drawing`);
  return { x: columnX.value[party.column], y: ROW_Y[party.row] };
}

/** A link leaves the side of its tile that faces the other, and bends once when they are on different rows. */
function pathOf(link: FlowLink): string {
  const from = boxOf(link.from);
  const to = boxOf(link.to);
  const goesRight = to.x > from.x;
  const startX = goesRight ? from.x + tileWidth.value : from.x;
  const endX = goesRight ? to.x : to.x + tileWidth.value;
  const startY = from.y + tileHeight.value / 2;
  const endY = to.y + tileHeight.value / 2;
  if (startY === endY) return `M${startX} ${startY} L${endX} ${endY}`;
  const middleX = (startX + endX) / 2;
  return `M${startX} ${startY} C${middleX} ${startY} ${middleX} ${endY} ${endX} ${endY}`;
}

/** Where a link's words go: their anchor, and their lines from the top. */
interface LabelPlace {
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  lines: string[];
}

/** How far a curved link's words keep from the curve, and the step between their lines. */
const CURVE_CLEARANCE = 16;
const LINE_HEIGHT = 13;
/** Beside a curve the room is about a column's width: longer words go on two lines. */
const LONGEST_LINE = 22;

/** A label on one line, or on two broken at the comma (else the space) nearest its middle. */
function linesOf(label: string): string[] {
  if (label.length <= LONGEST_LINE) return [label];
  const afterCommas = [...label.matchAll(/, /g)].map((match) => (match.index ?? 0) + 1);
  const spaces = [...label.matchAll(/ /g)].map((match) => match.index ?? 0);
  const breaks = afterCommas.length > 0 ? afterCommas : spaces;
  if (breaks.length === 0) return [label];
  const middle = label.length / 2;
  const at = breaks.reduce((best, candidate) => (Math.abs(candidate - middle) < Math.abs(best - middle) ? candidate : best));
  return [label.slice(0, at).trim(), label.slice(at).trim()];
}

/**
 * Where a link's words go. Between two tiles of a row the gap is narrow, so the words sit over
 * the tiles' tops (and a link back, under their feet). A link between rows bends through the
 * band between them, nearly upright at its middle: its words sit beside that middle, on the side
 * away from the drawing's centre, so that they cross neither their own curve nor another's.
 */
function labelOf(link: FlowLink, index: number): LabelPlace {
  const from = boxOf(link.from);
  const to = boxOf(link.to);
  const middleX = (from.x + to.x) / 2 + tileWidth.value / 2;
  if (from.y !== to.y) {
    const lines = linesOf(link.label);
    const middleY = (from.y + to.y) / 2 + tileHeight.value / 2;
    // The first baseline, so that the lines' block is centred on the curve's middle
    const y = middleY - ((lines.length - 1) * LINE_HEIGHT) / 2 + 4;
    if (middleX < WIDTH / 2) return { x: middleX - CURVE_CLEARANCE, y, anchor: 'end', lines };
    return { x: middleX + CURVE_CLEARANCE, y, anchor: 'start', lines };
  }
  const isReturn = props.data.links.slice(0, index).some((other) => other.from === link.to && other.to === link.from);
  return { x: middleX, y: isReturn ? from.y + tileHeight.value + 18 : from.y - 10, anchor: 'middle', lines: [link.label] };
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
      <text v-for="(heading, column) in data.columns" :key="heading" class="bv-flow-heading" :x="columnX[column] + tileWidth / 2" y="18" text-anchor="middle">{{ heading }}</text>
      <g
        v-for="(link, index) in data.links"
        :key="`${link.from}-${link.to}`"
        class="bv-flow-link"
        :class="{ 'is-shown': index < data.steps[step].links, 'is-absent': link.isAbsent === true }"
      >
        <VisualWire :d="pathOf(link)" :state="wireState(step, index)" :pulse="index === data.steps[step].links - 1 && link.isAbsent !== true" :beat="step" />
        <text class="bv-flow-label" :x="labelOf(link, index).x" :y="labelOf(link, index).y" :text-anchor="labelOf(link, index).anchor">
          <tspan
            v-for="(line, lineIndex) in labelOf(link, index).lines"
            :key="line"
            :x="labelOf(link, index).x"
            :dy="lineIndex === 0 ? 0 : LINE_HEIGHT"
          >
            {{ line }}
          </tspan>
        </text>
      </g>
      <template v-for="party in data.parties" :key="party.id">
        <!-- The tile draws its value; its upper line is drawn here, wrapped to fit it -->
        <VisualNode
          :x="columnX[party.column]"
          :y="ROW_Y[party.row]"
          :width="tileWidth"
          :height="tileHeight"
          label=""
          :value="party.label"
          :state="party.isOurs ? 'lit' : 'idle'"
        />
        <text
          v-for="(line, lineIndex) in detailLines.get(party.id)"
          :key="`${party.id}-${lineIndex}`"
          class="rv-node-label"
          :x="columnX[party.column] + TILE_PADDING"
          :y="ROW_Y[party.row] + 17 + lineIndex * DETAIL_LINE_HEIGHT"
        >
          {{ line }}
        </text>
      </template>
    </svg>
  </StepFrame>
</template>
