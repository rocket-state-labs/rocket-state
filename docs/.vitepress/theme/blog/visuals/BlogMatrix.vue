<script setup lang="ts">
/**
 * A matrix in steps: rows against columns, filled a column (or a row) at a time, the row the story
 * is about lit in orange at the end. It is a real table, so a screen reader reads it as one, and
 * every row and column keeps its place from the first frame: a step only fills or lights cells.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../components/StepFrame.vue';
import type { MatrixData } from './types.ts';

const props = defineProps<{ data: MatrixData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

function rowState(step: number, row: number): Record<string, boolean> {
  const current = props.data.steps[step];
  return {
    'is-shown': row < current.rows,
    'is-lit': current.lit?.includes(row) === true,
    'is-quiet': current.isQuiet === true,
  };
}

/** A text's parts: those in backticks are code. */
function partsOf(text: string): Array<{ text: string; isCode: boolean }> {
  return text
    .split('`')
    .map((part, index) => ({ text: part, isCode: index % 2 === 1 }))
    .filter((part) => part.text !== '');
}

function isFilled(step: number, row: number, column: number): boolean {
  const current = props.data.steps[step];
  return row < current.rows && column < current.columns;
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="bv-matrix-wrap">
      <table class="bv-matrix" :aria-label="data.alt">
        <thead>
          <tr>
            <th scope="col" class="bv-corner">{{ data.corner }}</th>
            <th v-for="column in data.columns" :key="column" scope="col">{{ column }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, rowIndex) in data.rows"
            :key="row.label"
            class="bv-row"
            :class="rowState(step, rowIndex)"
            :style="{ '--bv-row': rowIndex }"
          >
            <th scope="row">
              <template v-for="(part, partIndex) in partsOf(row.label)" :key="partIndex">
                <code v-if="part.isCode">{{ part.text }}</code>
                <template v-else>{{ part.text }}</template>
              </template>
            </th>
            <td
              v-for="(cell, columnIndex) in row.cells"
              :key="columnIndex"
              class="bv-cell"
              :class="{ 'is-filled': isFilled(step, rowIndex, columnIndex), 'is-text': cell.text !== undefined }"
              :style="{ '--bv-column': columnIndex }"
            >
              <span v-if="cell.mark === 'yes'" class="bv-tick" role="img" aria-label="yes">
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4l2.9 2.9 6.1-6.6" /></svg>
              </span>
              <span v-else-if="cell.mark === 'no'" class="bv-empty" role="img" aria-label="no" />
              <span v-else class="bv-text">
                <template v-for="(part, partIndex) in partsOf(cell.text ?? '')" :key="partIndex">
                  <code v-if="part.isCode">{{ part.text }}</code>
                  <template v-else>{{ part.text }}</template>
                </template>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="data.source" class="bv-source">{{ data.source }}</p>
    </div>
  </StepFrame>
</template>
