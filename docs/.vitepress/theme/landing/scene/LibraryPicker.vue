<script setup lang="ts">
/**
 * The row of libraries under the hero's replay: one button per library, with its logo, the
 * one on stage marked and named. A toolbar: Tab reaches the row once, the arrow keys (and
 * Home and End) move along it, Enter or Space puts a library on stage. On a narrow screen the
 * row scrolls sideways inside itself and keeps the one on stage in view.
 *
 * It only draws and reports: `select` says which library was clicked, and the scene decides.
 */
import { nextTick, ref, watch } from 'vue';
import LibraryLogo from '../../components/LibraryLogo.vue';
import type { SiteLibrary } from '../../libraries/libraries';

const props = defineProps<{
  libraries: readonly SiteLibrary[];
  selectedId: string;
}>();

const emit = defineEmits<{ select: [id: string] }>();

const row = ref<HTMLElement>();
const buttons = ref<HTMLButtonElement[]>([]);
/** The button Tab lands on: the one on stage until the arrows move along the row. */
const focusIndex = ref(
  Math.max(
    0,
    props.libraries.findIndex((library) => library.id === props.selectedId),
  ),
);

/** Scrolls the row, never the page, so that the button at `index` is in view. */
function bringIntoView(index: number): void {
  const rowElement = row.value;
  const button = buttons.value[index];
  if (rowElement === undefined || button === undefined) {
    return;
  }
  const margin = 28;
  const left = button.offsetLeft - margin;
  const right = button.offsetLeft + button.offsetWidth + margin - rowElement.clientWidth;
  if (rowElement.scrollLeft > left) {
    rowElement.scrollTo({ left, behavior: 'smooth' });
  } else if (rowElement.scrollLeft < right) {
    rowElement.scrollTo({ left: right, behavior: 'smooth' });
  }
}

watch(
  () => props.selectedId,
  (id) => {
    const index = props.libraries.findIndex((library) => library.id === id);
    focusIndex.value = index;
    // The button widens to show its name; measure once it has
    void nextTick(() => setTimeout(() => bringIntoView(index), 260));
  },
);

function onKeydown(event: KeyboardEvent): void {
  const lastIndex = props.libraries.length - 1;
  let nextIndex = focusIndex.value;
  if (event.key === 'ArrowRight') {
    nextIndex = focusIndex.value === lastIndex ? 0 : focusIndex.value + 1;
  } else if (event.key === 'ArrowLeft') {
    nextIndex = focusIndex.value === 0 ? lastIndex : focusIndex.value - 1;
  } else if (event.key === 'Home') {
    nextIndex = 0;
  } else if (event.key === 'End') {
    nextIndex = lastIndex;
  } else {
    return;
  }
  event.preventDefault();
  focusIndex.value = nextIndex;
  buttons.value[nextIndex]?.focus();
  bringIntoView(nextIndex);
}
</script>

<template>
  <div
    ref="row"
    class="rs-scene-libraries"
    role="toolbar"
    aria-label="State library in the replay"
    @keydown="onKeydown"
  >
    <button
      v-for="(library, index) in libraries"
      :key="library.id"
      ref="buttons"
      type="button"
      class="rs-scene-library"
      :class="{ 'is-active': library.id === selectedId }"
      :aria-pressed="library.id === selectedId"
      :tabindex="index === focusIndex ? 0 : -1"
      :title="library.name"
      @click="emit('select', library.id)"
      @focus="focusIndex = index"
    >
      <LibraryLogo :id="library.logo" />
      <span class="rs-scene-library-name">
        <span>{{ library.name }}</span>
      </span>
      <span class="rs-scene-library-progress" aria-hidden="true"><i /></span>
    </button>
  </div>
</template>

<style scoped>
.rs-scene-libraries {
  display: flex;
  gap: 6px;
  padding: 3px;
  margin: -3px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
}

.rs-scene-libraries::-webkit-scrollbar {
  display: none;
}

.rs-scene-library {
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  height: 38px;
  padding: 0 10px;
  border: 1px solid var(--rs-border);
  border-radius: 10px;
  background: var(--rs-paper);
  color: var(--rs-text-muted);
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  overflow: hidden;
  transition:
    border-color 0.2s ease,
    color 0.2s ease,
    background-color 0.2s ease;
}

.rs-scene-library:hover {
  border-color: var(--rs-border-strong);
  color: var(--rs-text);
}

.rs-scene-library.is-active {
  border-color: var(--rs-border-strong);
  color: var(--rs-text);
}

.rs-scene-library:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

/* Every logo in one box, at one weight: the row reads as one set, not eleven brands */
.rs-scene-library :deep(.rs-library-logo) {
  width: 18px;
  height: 18px;
  margin: 0;
  vertical-align: 0;
  opacity: 0.72;
  filter: grayscale(0.3);
  transition:
    opacity 0.2s ease,
    filter 0.2s ease;
}

.rs-scene-library :deep(.rs-library-logo img) {
  max-width: 18px;
  max-height: 18px;
}

.rs-scene-library :deep(.rs-library-logo .rs-mark) {
  width: 21px;
}

.dark .rs-scene-library :deep(.rs-library-logo) {
  opacity: 0.88;
  filter: grayscale(0.15);
}

.rs-scene-library:hover :deep(.rs-library-logo),
.rs-scene-library.is-active :deep(.rs-library-logo) {
  opacity: 1;
  filter: none;
}

/* The name of the one on stage opens beside its logo; the others keep theirs for a reader */
.rs-scene-library-name {
  display: grid;
  grid-template-columns: 0fr;
  transition:
    grid-template-columns 0.32s cubic-bezier(0.2, 0.8, 0.2, 1),
    margin-left 0.32s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-scene-library-name > span {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

.rs-scene-library.is-active .rs-scene-library-name {
  grid-template-columns: 1fr;
  margin-left: 8px;
}

.rs-scene-library-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--rs-border);
  opacity: 0;
}

.rs-scene-library.is-active .rs-scene-library-progress {
  opacity: 1;
}

.rs-scene-library-progress i {
  display: block;
  height: 100%;
  background: var(--rs-orange);
  transform-origin: left center;
  transform: scaleX(var(--rs-library-progress, 0));
}

@media (max-width: 560px) {
  /* The row runs to the screen's edges and fades there, so a reader sees there is more */
  .rs-scene-libraries {
    margin: -3px -24px;
    padding: 3px 24px;
    scroll-padding: 0 24px;
    -webkit-mask-image: linear-gradient(
      to right,
      transparent 0,
      #000 22px,
      #000 calc(100% - 22px),
      transparent 100%
    );
    mask-image: linear-gradient(
      to right,
      transparent 0,
      #000 22px,
      #000 calc(100% - 22px),
      transparent 100%
    );
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-scene-library-name {
    transition: none;
  }
}
</style>
