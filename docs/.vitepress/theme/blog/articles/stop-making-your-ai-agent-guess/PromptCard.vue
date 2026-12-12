<script setup lang="ts">
/**
 * The five-step prompt as a card a reader copies from: the brackets to fill in, the steps that
 * gather evidence, the steps that change code, and the stop rule, each lit in turn. The text is
 * plain and selectable, and the button copies all of it.
 */
import { computed, ref } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { PROMPT } from './prompt.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** Which part of the prompt a line belongs to: the brief, the evidence steps, the change steps, the stop rule. */
type Part = 'brief' | 'evidence' | 'change' | 'stop' | 'gap';

const LINES = (() => {
  let step = 0;
  return PROMPT.split('\n').map((text) => {
    const numbered = /^(\d)\. /.exec(text);
    if (numbered) step = Number(numbered[1]);
    // An empty line keeps its height, and is never lit
    if (text === '') return { text, part: 'gap' as Part, pieces: [{ piece: ' ', isBlank: false }] };
    let part: Part = 'brief';
    if (text.startsWith('If two patches fail')) part = 'stop';
    else if (step >= 4) part = 'change';
    else if (step >= 1) part = 'evidence';
    // A blank to fill in, `[this]`, is drawn as one
    const pieces = text.split(/(\[[^\]]+\])/).map((piece) => ({ piece, isBlank: /^\[[^\]]+\]$/.test(piece) }));
    return { text, part, pieces };
  });
})();

const LIT_PART: Part[] = ['brief', 'evidence', 'change', 'stop'];

const copied = ref(false);
async function copyPrompt(): Promise<void> {
  await navigator.clipboard?.writeText(PROMPT);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1600);
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="pc-card">
      <div class="pc-bar">
        <span class="pc-dots" aria-hidden="true"><i /><i /><i /></span>
        <span class="pc-name">prompt</span>
        <button type="button" class="pc-copy" @click="copyPrompt">{{ copied ? 'Copied' : 'Copy prompt' }}</button>
      </div>
      <pre class="pc-text"><span
          v-for="(line, index) in LINES"
          :key="index"
          class="pc-line"
          :class="[`is-${line.part}`, { 'is-lit': line.part === LIT_PART[step] }]"
        ><template v-for="(piece, pieceIndex) in line.pieces" :key="pieceIndex"><mark
              v-if="piece.isBlank"
              class="pc-blank"
              :class="{ 'is-pulsing': step === 0 }"
            >{{ piece.piece }}</mark><template v-else>{{ piece.piece }}</template></template>
</span></pre>
    </div>
  </StepFrame>
</template>

<style scoped>
.pc-card {
  overflow: hidden;
  border: 1px solid var(--rs-panel-border);
  border-radius: 10px;
  background: var(--rs-panel);
  color: var(--rs-panel-text);
  font-family: var(--rs-font-mono);
}

.pc-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 38px;
  padding: 0 10px 0 14px;
  border-bottom: 1px solid var(--rs-panel-border);
  color: var(--rs-panel-label);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.pc-dots {
  display: inline-flex;
  gap: 5px;
}

.pc-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #33363d;
}

.pc-copy {
  margin-left: auto;
  padding: 4px 10px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 6px;
  background: var(--rs-panel-soft);
  color: var(--rs-panel-bright);
  font: inherit;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    color 0.2s ease;
}

.pc-copy:hover,
.pc-copy:focus-visible {
  border-color: var(--rs-orange);
  color: var(--rs-orange-light);
}

.vp-doc .pc-text,
.pc-text {
  margin: 0;
  padding: 14px 16px 16px;
  overflow-x: auto;
  background: none;
  font: inherit;
  font-size: 12px;
  line-height: 1.65;
  /* The prompt keeps its own line breaks: a narrow screen scrolls it sideways, as code does */
  white-space: pre;
}

.pc-line {
  display: block;
  margin: 0 -16px;
  padding: 0 14px;
  border-left: 2px solid transparent;
  color: var(--rs-panel-label);
  transition:
    color 0.4s ease,
    background-color 0.4s ease,
    border-color 0.4s ease;
}

.pc-line.is-lit {
  border-left-color: var(--rs-orange);
  background: rgba(246, 130, 31, 0.12);
  color: var(--rs-panel-bright);
}

.pc-blank {
  padding: 0 2px;
  border-radius: 3px;
  background: rgba(246, 130, 31, 0.18);
  color: var(--rs-orange-light);
}

.pc-blank.is-pulsing {
  animation: pc-pulse 1.4s ease-in-out 2;
}

@keyframes pc-pulse {
  50% {
    background: rgba(246, 130, 31, 0.42);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pc-line,
  .pc-copy {
    transition: none;
  }

  .pc-blank.is-pulsing {
    animation: none;
  }
}
</style>
