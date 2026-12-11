<script setup lang="ts">
/**
 * The code of one library, in the editor of the home page: the entry file that turns the
 * session on, once, and the store's own file. The lines the app adds are marked with a `+`
 * and drawn in, one after another, each time a library is shown (`playCount`).
 */
import { computed } from 'vue';
import LibraryLogo from '../../components/LibraryLogo.vue';
import { codeOf } from './storeCode';
import { STORE_SAMPLES } from './storeEvents';

const props = defineProps<{
  /** The file of the store, in `samples/`, and the name the editor gives it. */
  file: string;
  fileName: string;
  /** `samples/session.ts`, or the DevTools bridge's for an app with pods. */
  sessionFile: string;
  libraryName: string;
  logo: string;
  /** Each new count draws the added lines again. */
  playCount: number;
}>();

const panes = computed(() => {
  const storeLines = codeOf(props.file);
  const sessionLines = codeOf(props.sessionFile);
  return [
    { id: 'session', name: 'main.ts', note: 'once, in development', lines: sessionLines },
    { id: 'store', name: props.fileName, note: '', lines: storeLines },
  ];
});

/**
 * The most lines any library's files have together: the editor keeps that height whichever
 * library it shows, so the page below it does not move as the reader goes from one to another.
 */
const MOST_LINES = Math.max(
  ...STORE_SAMPLES.map(
    (sample) =>
      codeOf(sample.file).length +
      codeOf(sample.session === 'pods' ? 'sessionWithPods.ts' : 'session.ts').length,
  ),
);

/** The added lines are drawn in the order they come, across both files. */
function addedOrder(paneIndex: number, lineIndex: number): number {
  let order = 0;
  for (let index = 0; index < paneIndex; index += 1) {
    order += panes.value[index].lines.filter((line) => line.isAdded).length;
  }
  return order + panes.value[paneIndex].lines.slice(0, lineIndex).filter((line) => line.isAdded).length;
}
</script>

<template>
  <div class="rs-seditor">
    <div class="rs-seditor-bar">
      <span class="rs-seditor-dots" aria-hidden="true"><i /><i /><i /></span>
      <Transition name="rs-seditor-swap" mode="out-in">
        <span :key="libraryName" class="rs-seditor-library">
          <LibraryLogo :id="logo" />
          {{ libraryName }}
        </span>
      </Transition>
      <span class="rs-seditor-legend"><b>+</b> the lines you add</span>
    </div>
    <div
      :key="`${file}-${playCount}`"
      class="rs-seditor-files"
      :style="{ '--rs-most-lines': MOST_LINES }"
    >
      <div
        v-for="(pane, paneIndex) in panes"
        :key="pane.id"
        class="rs-seditor-pane"
        :class="`is-${pane.id}`"
      >
        <div class="rs-seditor-file">
          <span>{{ pane.name }}</span>
          <span v-if="pane.note">{{ pane.note }}</span>
        </div>
        <pre class="rs-seditor-code"><code><span
          v-for="(line, lineIndex) in pane.lines"
          :key="lineIndex"
          class="rs-seditor-line"
          :class="{ 'is-added': line.isAdded }"
          :style="line.isAdded ? { '--rs-added-order': addedOrder(paneIndex, lineIndex) } : undefined"
        ><span class="rs-seditor-gutter" aria-hidden="true">{{ line.isAdded ? '+' : lineIndex + 1 }}</span><span class="rs-seditor-text"><span v-for="(token, tokenIndex) in line.tokens" :key="tokenIndex" :class="`sx-${token.kind}`">{{ token.text }}</span></span>
</span></code></pre>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rs-seditor {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--rs-panel-border);
  border-radius: 14px;
  background: var(--rs-panel);
  color: var(--rs-panel-text);
  overflow: hidden;
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06),
    0 14px 30px -10px rgba(22, 24, 28, 0.22),
    0 40px 70px -30px rgba(22, 24, 28, 0.3);
}

:global(.dark) .rs-seditor {
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.03),
    0 18px 40px -12px rgba(0, 0, 0, 0.7),
    0 40px 80px -30px rgba(0, 0, 0, 0.8);
}

.rs-seditor-bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 38px;
  padding: 0 14px;
  border-bottom: 1px solid var(--rs-panel-border);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-panel-label);
}

.rs-seditor-dots {
  display: inline-flex;
  gap: 6px;
}

.rs-seditor-dots i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #3a3d44;
}

.rs-seditor-library {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding-left: 12px;
  border-left: 1px solid var(--rs-panel-border);
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--rs-panel-bright);
  white-space: nowrap;
}

.rs-seditor-library :deep(.rs-library-logo) {
  margin: 0;
}

/* The logos drawn for a light page keep their edge on the panel */
.rs-seditor-library :deep(.rs-library-logo img) {
  filter: drop-shadow(0 0 1px rgba(255, 255, 255, 0.55));
}

.rs-seditor-library :deep(.rs-react-atom) {
  color: #58c4dc;
}

.rs-seditor-legend {
  margin-left: auto;
  white-space: nowrap;
}

.rs-seditor-legend b {
  color: var(--rs-orange);
  font-weight: 600;
}

.rs-seditor-swap-enter-active,
.rs-seditor-swap-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.rs-seditor-swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.rs-seditor-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* ------------------------------------------------------------------ the files */

.rs-seditor-files {
  --rs-line-height: 20.5px;
  flex: 1;
  display: flex;
  flex-direction: column;
  /* Two file names, their padding, a rule, and the most lines any library has */
  min-height: calc(2 * 40px + 1px + var(--rs-most-lines) * var(--rs-line-height));
  animation: rs-seditor-arrive 0.42s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes rs-seditor-arrive {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

.rs-seditor-pane.is-store {
  flex: 1;
  border-top: 1px solid var(--rs-panel-border);
}

.rs-seditor-file {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 16px 0 46px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--rs-panel-label);
}

.rs-seditor-file span:first-child {
  color: var(--rs-panel-text);
  text-transform: none;
  letter-spacing: 0;
  font-size: 11.5px;
}

.rs-seditor-code {
  margin: 0;
  padding: 6px 0 10px;
  overflow-x: auto;
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  line-height: var(--rs-line-height);
  background: none;
}

.rs-seditor-code code {
  display: block;
  min-width: max-content;
  font: inherit;
  padding: 0;
  background: none;
  color: var(--rs-panel-text);
}

.rs-seditor-line {
  position: relative;
  display: grid;
  grid-template-columns: 40px max-content;
  padding-right: 18px;
}

.rs-seditor-gutter {
  padding-right: 14px;
  text-align: right;
  font-size: 10.5px;
  color: #4a4e57;
  user-select: none;
}

.rs-seditor-text {
  position: relative;
  white-space: pre;
}

/* A line the app adds: a `+` for its number, an orange edge, and a light drawn across it */
.rs-seditor-line.is-added {
  --rs-added-delay: calc(0.32s + var(--rs-added-order, 0) * 0.11s);
}

.rs-seditor-line.is-added .rs-seditor-gutter {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--rs-orange);
}

.rs-seditor-line.is-added::before {
  content: '';
  position: absolute;
  inset: 0;
  border-left: 2px solid var(--rs-orange);
  background: linear-gradient(90deg, rgba(246, 130, 31, 0.16), rgba(246, 130, 31, 0.05) 70%, transparent);
  transform-origin: left center;
  animation: rs-seditor-draw 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) var(--rs-added-delay) backwards;
  pointer-events: none;
}

.rs-seditor-line.is-added .rs-seditor-text {
  color: var(--rs-panel-bright);
}

@keyframes rs-seditor-draw {
  from {
    transform: scaleX(0);
    opacity: 0;
  }
}

@media (max-width: 560px) {
  .rs-seditor-legend {
    display: none;
  }

  .rs-seditor-files {
    --rs-line-height: 19.5px;
  }

  .rs-seditor-code {
    font-size: 12px;
  }

  .rs-seditor-line {
    grid-template-columns: 30px max-content;
  }

  .rs-seditor-gutter {
    padding-right: 10px;
  }

  .rs-seditor-file {
    padding-left: 30px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-seditor-files,
  .rs-seditor-line.is-added::before {
    animation: none;
  }

  .rs-seditor-swap-enter-active,
  .rs-seditor-swap-leave-active {
    transition: none;
  }
}
</style>
