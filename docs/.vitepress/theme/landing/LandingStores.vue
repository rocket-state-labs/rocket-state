<script setup lang="ts">
/**
 * "Bring your own state": the code that connects the reader's own library, and what their
 * agent reads once it is connected. One file per library (`stores/samples/`, each run against
 * a real server by `tests/docs.homeStores.*`), the lines the app adds marked, and beside it
 * the event the server holds after one call.
 *
 * The library shown is the one the reader picked anywhere on the page (`pickedLibraryId`),
 * Redux until they pick one; a click here picks it for the whole page. "Any other store" is
 * a choice of this section only: it names no library, so it picks none.
 */
import { computed, nextTick, ref, watch } from 'vue';
import { LIBRARIES, libraryOf } from '../libraries/libraries';
import { pickedLibraryId, pickLibrary } from '../libraries/pickedLibrary';
import LibraryPicker from './stores/LibraryPicker.vue';
import StoreEditor from './stores/StoreEditor.vue';
import StoreReadout from './stores/StoreReadout.vue';
import { sampleOf } from './stores/storeEvents';
import { useReveal } from './useReveal';

/** What the section shows until the reader picks a library. */
const FIRST_LIBRARY_ID = 'redux';
const OTHER_ID = 'other';

const root = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useReveal('stores', root);

/** The reader chose "Any other store" here, since their last pick of a library. */
const isOtherChosen = ref(false);
watch(pickedLibraryId, () => {
  isOtherChosen.value = false;
});

const chosenId = computed(() =>
  isOtherChosen.value ? OTHER_ID : (pickedLibraryId.value ?? FIRST_LIBRARY_ID),
);
const sample = computed(() => sampleOf(chosenId.value));

const shown = computed(() => {
  if (chosenId.value === OTHER_ID) {
    return {
      name: 'Any other store',
      logo: '',
      guideText: 'Report any store with reportStore()',
      guideLink: '/reference/adapters#reportstore',
    };
  }
  const library = libraryOf(chosenId.value);
  const isOurs = library.id === 'rocket';
  return {
    name: library.name,
    logo: library.logo,
    guideText: isOurs ? 'Start with the engine' : `The ${library.name} guide`,
    guideLink: library.link,
  };
});

/** Each library shown plays its lines and its answer again; nothing plays before the section is there. */
const playCount = ref(0);
const isStill = ref(false);

watch(hasArrived, (isThere) => {
  if (isThere) {
    isStill.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    playCount.value += 1;
  }
});

watch(chosenId, () => {
  if (hasArrived.value) {
    playCount.value += 1;
  }
});

/**
 * Where the row of libraries scrolls sideways (a phone), the one chosen is brought into it,
 * also when it was picked elsewhere on the page. Only the row moves, never the page.
 */
const pickerRow = ref<HTMLElement>();
watch(chosenId, async (id) => {
  await nextTick();
  const row = pickerRow.value;
  const tab = row?.querySelector<HTMLElement>(`[data-id="${id}"]`);
  if (row === undefined || tab === null || tab === undefined || row.scrollWidth <= row.clientWidth) {
    return;
  }
  const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const left = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  row.scrollTo({ left, behavior: isReduced ? 'auto' : 'smooth' });
});

function choose(id: string): void {
  if (id === OTHER_ID) {
    isOtherChosen.value = true;
    return;
  }
  isOtherChosen.value = false;
  pickLibrary(id);
}

const libraryCount = LIBRARIES.filter((library) => library.id !== 'rocket').length;
</script>

<template>
  <section
    ref="root"
    class="rs-lstores rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lstores-inner">
      <header class="rs-lstores-head">
        <h2 class="rs-rise">Bring your own state.</h2>
        <p class="rs-rise" style="--rs-rise-order: 1">
          Keep the state library you have. One line per store reports it to the MCP server, and
          your coding agent reads what every click changed and what changed it:
          {{ libraryCount }} libraries, any store of your own, and Rocket State's pods.
        </p>
      </header>

      <div ref="pickerRow" class="rs-lstores-picker rs-rise" style="--rs-rise-order: 2">
        <LibraryPicker
          :chosen-id="chosenId"
          controls="rs-lstores-panel"
          other-label="Any other store"
          @choose="choose"
        />
      </div>

      <div
        id="rs-lstores-panel"
        class="rs-lstores-body"
        role="tabpanel"
        :aria-labelledby="`rs-picker-${chosenId}`"
      >
        <div class="rs-lstores-code rs-rise" style="--rs-rise-order: 3">
          <StoreEditor
            :file="sample.file"
            :file-name="sample.shownFileName"
            :session-file="sample.session === 'pods' ? 'sessionWithPods.ts' : 'session.ts'"
            :library-name="shown.name"
            :logo="shown.logo"
            :play-count="playCount"
          />
        </div>
        <div class="rs-lstores-readout rs-rise" style="--rs-rise-order: 4">
          <StoreReadout
            :sample="sample"
            :logo="shown.logo"
            :guide-text="shown.guideText"
            :guide-link="shown.guideLink"
            :play-count="playCount"
            :is-still="isStill"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.rs-lstores {
  position: relative;
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper-tint);
}

.rs-lstores-inner {
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 44px var(--rs-gutter) 52px;
}

/* The heading on one line with what it promises beside it, as in the sections below */
.rs-lstores-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 48px;
  margin-bottom: 22px;
}

.rs-lstores h2 {
  margin: 0;
  border: 0;
  padding: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(32px, 3.3vw, 44px);
  line-height: 1.05;
  font-weight: 600;
  letter-spacing: -0.045em;
  color: var(--rs-text);
  white-space: nowrap;
}

.rs-lstores-head p {
  flex: 1 1 360px;
  max-width: 520px;
  margin: 0;
  font-size: 16.5px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

.rs-lstores-picker {
  margin-bottom: 20px;
}

.rs-lstores-body {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
  gap: 28px;
  align-items: stretch;
}

.rs-lstores-code,
.rs-lstores-readout {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.rs-lstores-code > *,
.rs-lstores-readout > * {
  flex: 1;
}

@media (max-width: 960px) {
  .rs-lstores-body {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }

  .rs-lstores-head p {
    max-width: none;
  }
}

@media (max-width: 560px) {
  .rs-lstores-inner {
    padding-top: 40px;
    padding-bottom: 44px;
  }

  .rs-lstores h2 {
    white-space: normal;
    text-wrap: balance;
  }

  .rs-lstores-head p {
    font-size: 16px;
  }

  /* Eleven logos and a word do not fit one line here: they scroll sideways, inside the row */
  .rs-lstores-picker {
    margin: 0 calc(var(--rs-gutter) * -1) 18px;
    padding: 6px var(--rs-gutter);
    overflow-x: auto;
    scrollbar-width: none;
    -webkit-mask-image: linear-gradient(to right, transparent 0, #000 14px, #000 calc(100% - 22px), transparent);
    mask-image: linear-gradient(to right, transparent 0, #000 14px, #000 calc(100% - 22px), transparent);
  }

  .rs-lstores-picker::-webkit-scrollbar {
    display: none;
  }

  .rs-lstores-picker :deep(.rs-picker) {
    flex-wrap: nowrap;
    width: max-content;
  }
}
</style>
