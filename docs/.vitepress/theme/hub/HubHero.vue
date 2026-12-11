<script setup lang="ts">
/**
 * The band under the title of a library's first page: the library, the session it reports to
 * and the coding agent that reads it, joined by wires that a report runs down; under them the
 * one import the app adds, and three facts. The library's logo and name are `LIBRARIES`'
 * (`libraries/libraries.ts`), the import path is its entry point, and the count of releases is
 * read from the compatibility record: nothing here is typed by hand but the names to import
 * and the third fact, which is the library's own.
 *
 *     <HubHero library="redux" lines="redux,redux-toolkit" imports="reduxReporter, reportReduxStore"
 *       fact="Imports nothing of Redux" fact-text="It reads the store you hand it." />
 *
 * It arrives as the home page's sections do, and a report runs down each wire in turn while it
 * is on screen. A reader who asked for less motion gets it still.
 */
import { computed, ref } from 'vue';
import LibraryLogo from '../components/LibraryLogo.vue';
import AssistantMark from '../landing/scene/AssistantMark.vue';
import { libraryOf } from '../libraries/libraries';
import { countReleases, linesOf } from './libraryFacts';
import { heroFactsOf, reportedThingOf } from './libraryWords';
import { useHubReveal } from './useHubReveal';

const props = defineProps<{
  library: string;
  /** The compatibility lines of the library: `redux,redux-toolkit`. */
  lines: string;
  /** The names the app imports from the entry point, separated by commas. */
  imports: string;
  /** The library's own third fact: a title, and a sentence under it. */
  fact: string;
  factText: string;
  /** What the library calls what is reported, under its name: by default, `libraryWords.ts`'s. */
  thing?: string;
}>();

const site = libraryOf(props.library);
const reportedThing = computed(() => props.thing ?? reportedThingOf(props.library));
const shownLines = linesOf(props.lines);
const releaseCount = countReleases(shownLines);
const ranges = shownLines.map((line) => `${line.name} ${line.range ?? ''}`.trim());
/** The first two facts, as the library's are (`libraryWords.ts`): `NODE_ENV` set in code. */
const facts = heroFactsOf(props.library, ranges.join(', '));
const productionText = facts.production.text.split('NODE_ENV');
const importLine = computed(() => `import { ${props.imports} } from '${site.entry}';`);

const root = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useHubReveal('hero', root);

const isCopied = ref(false);
async function copyImport(): Promise<void> {
  try {
    await navigator.clipboard.writeText(importLine.value);
    isCopied.value = true;
    setTimeout(() => {
      isCopied.value = false;
    }, 1600);
  } catch {
    // A browser that refuses the clipboard: the line is there to select
  }
}
</script>

<template>
  <div
    ref="root"
    class="rs-visual vp-raw rs-hub-hero rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore, 'has-arrived': hasArrived }"
  >
    <p class="visually-hidden">
      {{ site.name }} reports to the Rocket State MCP server, which your coding agent reads.
    </p>
    <div class="rs-hub-hero-flow" aria-hidden="true">
      <div class="rs-hub-hero-node rs-rise">
        <span class="rs-hub-hero-tile is-library"><LibraryLogo :id="site.logo" /></span>
        <b>{{ site.name }}</b>
        <span>{{ reportedThing }}</span>
      </div>
      <div class="rs-hub-hero-wire rs-rise" style="--rs-rise-order: 0.5">
        <i class="rs-hub-hero-comet" />
        <code>report</code>
      </div>
      <div class="rs-hub-hero-node rs-rise" style="--rs-rise-order: 1">
        <span class="rs-hub-hero-tile is-session"><i />mcp</span>
        <b>rocket-state mcp</b>
        <span>one session, eight tools</span>
      </div>
      <div class="rs-hub-hero-wire is-second rs-rise" style="--rs-rise-order: 1.5">
        <i class="rs-hub-hero-comet" />
        <code>read</code>
      </div>
      <div class="rs-hub-hero-node rs-rise" style="--rs-rise-order: 2">
        <span class="rs-hub-hero-tile is-agent">
          <AssistantMark assistant="claude" />
          <AssistantMark assistant="chatgpt" />
        </span>
        <b>Your coding agent</b>
        <span>any MCP client</span>
      </div>
    </div>

    <div class="rs-hub-hero-import rs-rise" style="--rs-rise-order: 2.5">
      <code>
        <span class="is-keyword">import</span> {{ '{' }} <span class="is-name">{{ imports }}</span> {{ '}' }}
        <span class="is-keyword">from</span> <span class="is-string">'{{ site.entry }}'</span>;
      </code>
      <button type="button" :aria-label="isCopied ? 'Copied' : 'Copy the import'" @click="copyImport">
        <svg v-if="isCopied" viewBox="0 0 16 16"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg>
        <svg v-else viewBox="0 0 16 16"><rect x="5" y="5" width="8" height="8" rx="1.6" /><path d="M3 10.5V4.6C3 3.7 3.7 3 4.6 3h5.9" /></svg>
      </button>
    </div>

    <dl class="rs-hub-hero-facts">
      <div class="rs-rise" style="--rs-rise-order: 3">
        <dt>{{ releaseCount }} releases tested</dt>
        <dd>{{ facts.releasesText }}</dd>
      </div>
      <div class="rs-rise" style="--rs-rise-order: 3.4">
        <dt>{{ facts.production.title }}</dt>
        <dd>
          <template v-for="(part, index) in productionText" :key="index"
            ><code v-if="index > 0">NODE_ENV</code>{{ part }}</template
          >
        </dd>
      </div>
      <div class="rs-rise" style="--rs-rise-order: 3.8">
        <dt>{{ fact }}</dt>
        <dd>{{ factText }}</dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
.rs-hub-hero {
  margin: 30px 0 36px;
  padding: 26px 24px 0;
  border: 1px solid var(--rs-border);
  border-radius: 18px;
  background:
    radial-gradient(120% 90% at 50% 0%, var(--rs-orange-soft), transparent 60%),
    var(--rs-paper-tint);
  overflow: hidden;
}

/* ------------------------------------------------- library, session, agent */

.rs-hub-hero-flow {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(36px, 0.7fr) minmax(0, 1fr) minmax(36px, 0.7fr) minmax(0, 1fr);
  align-items: start;
}

.rs-hub-hero-node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 0;
  text-align: center;
}

.rs-hub-hero-node b {
  margin-top: 8px;
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--rs-text);
}

.rs-hub-hero-node > span:last-child {
  font-size: 12.5px;
  color: var(--rs-text-faint);
}

.rs-hub-hero-tile {
  display: grid;
  place-items: center;
  width: 68px;
  height: 68px;
  border: 1px solid var(--rs-border);
  border-radius: 18px;
  background: var(--rs-paper);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06),
    0 16px 30px -14px rgba(22, 24, 28, 0.3);
}

.dark .rs-hub-hero-tile {
  box-shadow: 0 18px 34px -16px rgba(0, 0, 0, 0.8);
}

.rs-hub-hero-tile.is-library :deep(.rs-library-logo) {
  width: 36px;
  height: 36px;
  margin: 0;
}

/* The logo at the tile's size, whatever it is drawn as: a file, React's atom, the rocket */
.rs-hub-hero-tile.is-library :deep(.rs-library-logo img) {
  max-width: 36px;
  max-height: 36px;
}

.rs-hub-hero-tile.is-library :deep(.rs-library-logo .rs-react-atom),
.rs-hub-hero-tile.is-library :deep(.rs-library-logo .rs-mark) {
  width: 36px;
}

.rs-hub-hero-tile.is-library :deep(.rs-library-logo img),
.rs-hub-hero-tile.is-library :deep(.rs-library-logo svg) {
  width: 36px;
  height: 36px;
}

.rs-hub-hero-tile.is-session {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-color: var(--rs-panel-border);
  background: var(--rs-panel);
  font-family: var(--rs-font-mono);
  font-size: 13px;
  color: var(--rs-panel-bright);
}

.rs-hub-hero-tile.is-session i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--rs-orange);
  box-shadow: 0 0 0 3px rgba(246, 130, 31, 0.25);
}

.rs-hub-hero-tile.is-agent {
  display: flex;
  gap: 6px;
  color: var(--rs-text);
}

.rs-hub-hero-tile.is-agent :deep(svg) {
  width: 20px;
  height: 20px;
}

/* A wire between two tiles, level with their middles; a report runs down it in turn */
.rs-hub-hero-wire {
  position: relative;
  height: 68px;
  margin: 0 -6px;
}

.rs-hub-hero-wire::before {
  content: '';
  position: absolute;
  top: 34px;
  left: 0;
  right: 0;
  border-top: 1.6px dashed var(--rs-text-ghost);
  opacity: 0.7;
}

.rs-hub-hero-wire code {
  position: absolute;
  top: 44px;
  left: 50%;
  transform: translateX(-50%);
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--rs-text-ghost);
}

.rs-hub-hero-comet {
  position: absolute;
  top: 32.5px;
  left: 0;
  width: 22px;
  height: 4px;
  border-radius: 4px;
  background: linear-gradient(90deg, transparent, var(--rs-orange));
  box-shadow: 0 0 8px rgba(246, 130, 31, 0.6);
  opacity: 0;
}

.rs-hub-hero.has-arrived .rs-hub-hero-comet {
  animation: rs-hub-hero-travel 3.2s cubic-bezier(0.45, 0.05, 0.3, 1) infinite;
}

.rs-hub-hero.has-arrived .rs-hub-hero-wire.is-second .rs-hub-hero-comet {
  animation-delay: 0.9s;
}

@keyframes rs-hub-hero-travel {
  0% {
    left: 0;
    opacity: 0;
  }
  6% {
    opacity: 1;
  }
  26% {
    opacity: 1;
  }
  32%,
  100% {
    left: calc(100% - 22px);
    opacity: 0;
  }
}

/* ----------------------------------------------------------------- the import */

.rs-hub-hero-import {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 26px auto 0;
  padding: 10px 10px 10px 16px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 12px;
  background: var(--rs-panel);
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-panel-text);
}

.rs-hub-hero-import code {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.rs-hub-hero-import .is-keyword {
  color: #c792ea;
}

.rs-hub-hero-import .is-name {
  color: var(--rs-panel-bright);
}

.rs-hub-hero-import .is-string {
  color: var(--rs-orange-light);
}

.rs-hub-hero-import button {
  flex: none;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 8px;
  background: var(--rs-panel-soft);
  color: var(--rs-panel-label);
  cursor: pointer;
  transition: color 0.2s ease;
}

.rs-hub-hero-import button:hover {
  color: var(--rs-panel-bright);
}

.rs-hub-hero-import button:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-hub-hero-import svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* ------------------------------------------------------------------ the facts */

.rs-hub-hero-facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 24px -24px 0;
  border-top: 1px solid var(--rs-border);
}

.rs-hub-hero-facts > div {
  padding: 16px 20px 18px;
  border-left: 1px solid var(--rs-border);
}

.rs-hub-hero-facts > div:first-child {
  border-left: 0;
}

.rs-hub-hero-facts dt {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--rs-text);
}

.rs-hub-hero-facts dd {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--rs-text-faint);
}

.rs-hub-hero-facts code {
  font-family: var(--rs-font-mono);
  font-size: 12px;
}

@media (max-width: 640px) {
  .rs-hub-hero {
    padding: 20px 14px 0;
  }

  .rs-hub-hero-tile {
    width: 54px;
    height: 54px;
    border-radius: 15px;
  }

  .rs-hub-hero-wire {
    height: 54px;
  }

  .rs-hub-hero-wire::before {
    top: 27px;
  }

  .rs-hub-hero-comet {
    top: 25.5px;
  }

  .rs-hub-hero-wire code {
    top: 35px;
  }

  .rs-hub-hero-node b {
    font-size: 13px;
  }

  .rs-hub-hero-node > span:last-child {
    display: none;
  }

  .rs-hub-hero-facts {
    grid-template-columns: minmax(0, 1fr);
    margin: 20px -14px 0;
  }

  .rs-hub-hero-facts > div {
    border-left: 0;
    border-top: 1px solid var(--rs-border);
  }

  .rs-hub-hero-facts > div:first-child {
    border-top: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-hub-hero.has-arrived .rs-hub-hero-comet {
    animation: none;
  }
}
</style>
