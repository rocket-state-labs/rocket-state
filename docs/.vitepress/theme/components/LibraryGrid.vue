<script setup lang="ts">
/**
 * Every library of `LIBRARIES`, in its order, as a card that leads to its own pages: its logo,
 * the call that connects a store and the event the agent then reads, the best of what the agent
 * sees for it, and how many of its releases the daily checks have verified. The count is read
 * from `compatibility/verified.json` through `compatibilityData.ts`, never written here.
 *
 * Rocket State is the first card and leads to the Engine. The cards rise in as the home page's
 * sections do, the first time the grid is scrolled to (`useReveal`).
 */
import { withBase } from 'vitepress';
import { ref } from 'vue';
import { useReveal } from '../landing/useReveal';
import { LIBRARIES, type SiteLibrary } from '../libraries/libraries';
import { pickLibrary } from '../libraries/pickedLibrary';
import { LINE_SUMMARIES, listInWords } from './compatibilityData';
import LibraryLogo from './LibraryLogo.vue';
import { agentFactsOf, type LibraryAgentFacts } from './libraryAgentFacts';

interface LibraryCard {
  library: SiteLibrary;
  facts: LibraryAgentFacts;
  /** How many releases of its lines passed, and the names of those lines. */
  verifiedCount: number;
  verifiedOf: string;
  isEngine: boolean;
}

function cardOf(library: SiteLibrary): LibraryCard {
  const facts = agentFactsOf(library.id);
  const lines = LINE_SUMMARIES.filter((line) => facts.compatibilityLines.includes(line.id));
  return {
    library,
    facts,
    verifiedCount: lines.reduce((sum, line) => sum + line.count, 0),
    verifiedOf: listInWords([...new Set(lines.map((line) => line.name))]),
    isEngine: library.id === 'rocket',
  };
}

const cards = LIBRARIES.map(cardOf);

const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useReveal('library-grid', root);
</script>

<template>
  <div
    ref="root"
    class="rs-library-grid vp-raw rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <a
      v-for="(card, index) in cards"
      :key="card.library.id"
      class="rs-library-card rs-rise"
      :class="{ 'is-engine dark': card.isEngine }"
      :style="{ '--rs-rise-order': index }"
      :href="withBase(card.library.link)"
      @click="pickLibrary(card.library.id)"
    >
      <span class="rs-library-card-head">
        <span class="rs-library-card-logo"><LibraryLogo :id="card.library.logo" /></span>
        <span class="rs-library-card-name">{{ card.library.name }}</span>
        <span v-if="card.isEngine" class="rs-library-card-badge">The engine</span>
      </span>
      <span class="rs-library-card-sees">{{ card.facts.sees }}</span>
      <span class="rs-library-card-code">
        <code>{{ card.facts.connect }}</code>
        <span class="rs-library-card-event"><i />{{ card.facts.eventType }}</span>
      </span>
      <span class="rs-library-card-foot">
        <span class="rs-library-card-verified">
          <b>{{ card.verifiedCount }}</b>
          releases of {{ card.verifiedOf }} verified
        </span>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.5M8.5 4l4 4-4 4" /></svg>
      </span>
    </a>
  </div>
</template>

<style scoped>
.rs-library-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin: 28px 0 36px;
}

.rs-library-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 18px 18px 16px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 14px;
  background: var(--rs-paper);
  color: var(--rs-text);
  text-decoration: none;
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.05),
    0 12px 26px -16px rgba(22, 24, 28, 0.2);
  transition:
    border-color 0.25s ease,
    transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-library-card:hover {
  border-color: var(--rs-orange);
  transform: translateY(-2px);
}

.rs-library-card:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

/* Rocket State's card spans the row, in the home page's night sky */
.rs-library-card.is-engine {
  grid-column: 1 / -1;
  border-color: var(--rs-panel-border);
  background: radial-gradient(90% 140% at 100% 100%, rgba(246, 130, 31, 0.16), transparent 60%), #111317;
  color: var(--rs-panel-bright);
}

.rs-library-card.is-engine:hover {
  border-color: var(--rs-orange);
}

.rs-library-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rs-library-card-logo {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  flex: none;
  border: 1px solid var(--rs-border);
  border-radius: 10px;
  background: var(--rs-paper-tint);
}

.is-engine .rs-library-card-logo {
  border-color: var(--rs-panel-border);
  background: var(--rs-panel-soft);
}

.rs-library-card-logo :deep(.rs-library-logo) {
  width: 22px;
  height: 22px;
  margin: 0;
}

.rs-library-card-logo :deep(.rs-library-logo img) {
  max-width: 20px;
  max-height: 20px;
}

.rs-library-card-logo :deep(.rs-library-logo .rs-mark) {
  width: 24px;
}

.rs-library-card-name {
  font-family: var(--rs-font-display);
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.rs-library-card-badge {
  margin-left: auto;
  padding: 3px 9px;
  border: 1px solid rgba(246, 130, 31, 0.5);
  border-radius: 999px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--rs-orange-light);
}

.rs-library-card-sees {
  font-size: 14.5px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

.is-engine .rs-library-card-sees {
  color: var(--rs-panel-text);
}

.rs-library-card-code {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 12px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 9px;
  background: var(--rs-panel);
  font-family: var(--rs-font-mono);
  font-size: 12px;
}

.rs-library-card-code code {
  padding: 0;
  background: none;
  color: var(--rs-panel-bright);
  font: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.rs-library-card-event {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  overflow: hidden;
  color: var(--rs-panel-accent);
  white-space: nowrap;
}

.rs-library-card-event i {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--rs-orange);
  box-shadow: 0 0 6px rgba(246, 130, 31, 0.8);
}

.rs-library-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: auto;
  font-size: 13px;
  color: var(--rs-text-faint);
}

.is-engine .rs-library-card-foot {
  color: var(--rs-panel-label);
}

.rs-library-card-verified b {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  color: var(--rs-green-deep);
}

.is-engine .rs-library-card-verified b {
  color: var(--rs-green-light);
}

.rs-library-card-foot svg {
  width: 16px;
  height: 16px;
  flex: none;
  fill: none;
  stroke: var(--rs-orange-deep);
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.is-engine .rs-library-card-foot svg {
  stroke: var(--rs-orange-light);
}

.rs-library-card:hover .rs-library-card-foot svg {
  transform: translateX(3px);
}

@media (max-width: 640px) {
  .rs-library-grid {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-library-card,
  .rs-library-card-foot svg {
    transition: none;
  }

  .rs-library-card:hover {
    transform: none;
  }
}
</style>
