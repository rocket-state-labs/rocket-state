<script setup lang="ts">
/**
 * A row of every library the site documents, as logos: the one chosen also says its name.
 * It is a tab list: a click or the arrow keys choose, and the parent decides what that
 * means (the code section calls `pickLibrary`). After the libraries, a quieter choice that
 * names none: any other store.
 */
import { ref } from 'vue';
import LibraryLogo from '../../components/LibraryLogo.vue';
import { LIBRARIES } from '../../libraries/libraries';

const props = defineProps<{
  chosenId: string;
  /** The id of the panel the tabs control. */
  controls: string;
  /** The quiet choice at the end of the row, with no library of its own; none when undefined. */
  otherLabel?: string;
}>();

const emit = defineEmits<{ choose: [id: string] }>();

const OTHER_ID = 'other';
const choiceIds = [...LIBRARIES.map((library) => library.id), OTHER_ID];
const list = ref<HTMLElement>();

function choose(id: string): void {
  emit('choose', id);
}

/** Left and right move between the tabs, as in any tab list; Home and End go to either end. */
function onKeydown(event: KeyboardEvent): void {
  const ids = props.otherLabel === undefined ? choiceIds.slice(0, -1) : choiceIds;
  const index = ids.indexOf(props.chosenId);
  const lastIndex = ids.length - 1;
  const nextIndex = {
    ArrowRight: index === lastIndex ? 0 : index + 1,
    ArrowLeft: index <= 0 ? lastIndex : index - 1,
    Home: 0,
    End: lastIndex,
  }[event.key];
  if (nextIndex === undefined) {
    return;
  }
  event.preventDefault();
  choose(ids[nextIndex]);
  list.value?.querySelector<HTMLElement>(`[data-id="${ids[nextIndex]}"]`)?.focus();
}
</script>

<template>
  <div
    ref="list"
    class="rs-picker"
    role="tablist"
    aria-label="Your state library"
    @keydown="onKeydown"
  >
    <button
      v-for="library in LIBRARIES"
      :id="`rs-picker-${library.id}`"
      :key="library.id"
      type="button"
      role="tab"
      class="rs-picker-tab"
      :class="{ 'is-chosen': library.id === chosenId, 'is-ours': library.id === 'rocket' }"
      :data-id="library.id"
      :aria-selected="library.id === chosenId"
      :aria-controls="controls"
      :tabindex="library.id === chosenId ? 0 : -1"
      :title="library.name"
      @click="choose(library.id)"
    >
      <LibraryLogo :id="library.logo" />
      <span class="rs-picker-name">
        <span>{{ library.name }}</span>
      </span>
    </button>
    <button
      v-if="otherLabel !== undefined"
      id="rs-picker-other"
      type="button"
      role="tab"
      class="rs-picker-other"
      :class="{ 'is-chosen': chosenId === OTHER_ID }"
      :data-id="OTHER_ID"
      :aria-selected="chosenId === OTHER_ID"
      :aria-controls="controls"
      :tabindex="chosenId === OTHER_ID ? 0 : -1"
      @click="choose(OTHER_ID)"
    >
      {{ otherLabel }}
    </button>
  </div>
</template>

<style scoped>
.rs-picker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

/* A logo alone, until it is the one chosen: then its name opens beside it */
.rs-picker-tab {
  display: inline-flex;
  align-items: center;
  height: 44px;
  padding: 0 11px;
  border: 1px solid var(--rs-border);
  border-radius: 12px;
  background: var(--rs-paper);
  color: var(--rs-text-muted);
  cursor: pointer;
  transition:
    border-color 0.25s ease,
    box-shadow 0.3s ease,
    color 0.2s ease,
    transform 0.18s ease;
}

.rs-picker-tab:hover {
  border-color: var(--rs-border-strong);
  color: var(--rs-text);
  transform: translateY(-1px);
}

.rs-picker-tab:focus-visible,
.rs-picker-other:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-picker-tab :deep(.rs-library-logo) {
  flex: none;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  margin: 0;
  transition:
    filter 0.3s ease,
    opacity 0.3s ease;
}

.rs-picker-tab :deep(.rs-library-logo img) {
  max-width: 22px;
  max-height: 22px;
}

.rs-picker-tab :deep(.rs-library-logo .rs-mark) {
  width: 24px;
}

.rs-picker-tab :deep(.rs-library-logo .rs-react-atom) {
  width: 22px;
}

/* The ones not chosen step back a little, in colour and in weight */
.rs-picker-tab:not(.is-chosen) :deep(.rs-library-logo) {
  filter: saturate(0.55);
  opacity: 0.82;
}

.rs-picker-tab:not(.is-chosen):hover :deep(.rs-library-logo) {
  filter: none;
  opacity: 1;
}

.rs-picker-tab.is-chosen {
  border-color: var(--rs-orange);
  color: var(--rs-text);
  box-shadow:
    0 0 0 4px rgba(246, 130, 31, 0.16),
    0 10px 22px -14px rgba(22, 24, 28, 0.45);
}

/* The name opens by its grid row's width, so it slides rather than jumps */
.rs-picker-name {
  display: grid;
  grid-template-columns: 0fr;
  transition: grid-template-columns 0.42s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-picker-name > span {
  overflow: hidden;
  padding-left: 0;
  font-family: var(--rs-font-display);
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: -0.015em;
  white-space: nowrap;
  opacity: 0;
  transition:
    opacity 0.3s ease,
    padding 0.42s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-picker-tab.is-chosen .rs-picker-name {
  grid-template-columns: 1fr;
}

.rs-picker-tab.is-chosen .rs-picker-name > span {
  padding-left: 9px;
  opacity: 1;
  transition-delay: 0s, 0s;
}

/* Any other store: a choice in words, quieter than the libraries */
.rs-picker-other {
  height: 44px;
  margin-left: 6px;
  padding: 0 14px;
  border: 1px dashed var(--rs-border-strong);
  border-radius: 12px;
  background: none;
  font-family: var(--rs-font-body);
  font-size: 13.5px;
  color: var(--rs-text-faint);
  cursor: pointer;
  white-space: nowrap;
  transition:
    border-color 0.25s ease,
    color 0.2s ease,
    box-shadow 0.3s ease;
}

.rs-picker-other:hover {
  border-color: var(--rs-text-ghost);
  color: var(--rs-text);
}

.rs-picker-other.is-chosen {
  border-style: solid;
  border-color: var(--rs-orange);
  color: var(--rs-text);
  box-shadow: 0 0 0 4px rgba(246, 130, 31, 0.16);
}

@media (max-width: 560px) {
  .rs-picker-tab {
    height: 40px;
    padding: 0 9px;
  }

  .rs-picker-other {
    height: 40px;
    margin-left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-picker-tab,
  .rs-picker-name,
  .rs-picker-name > span {
    transition: none;
  }

  .rs-picker-tab:hover {
    transform: none;
  }
}
</style>
