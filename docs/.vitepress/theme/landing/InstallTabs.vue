<script setup lang="ts">
/**
 * The install command, for the package manager the reader uses. The choice is
 * remembered in this browser; a click on the command copies it.
 */
import { computed, onMounted, ref } from 'vue';

interface PackageManager {
  name: string;
  command: string;
}

const PACKAGE_MANAGERS: PackageManager[] = [
  { name: 'npm', command: 'npm i rocket-state' },
  { name: 'pnpm', command: 'pnpm add rocket-state' },
  { name: 'bun', command: 'bun add rocket-state' },
  { name: 'yarn', command: 'yarn add rocket-state' },
];

const STORAGE_KEY = 'rocket-state:package-manager';
const COPIED_MILLISECONDS = 1600;

const selectedIndex = ref(0);
const hasCopied = ref(false);
const tabs = ref<HTMLButtonElement[]>([]);
const selected = computed(() => PACKAGE_MANAGERS[selectedIndex.value]);

onMounted(() => {
  try {
    const remembered = window.localStorage.getItem(STORAGE_KEY);
    const rememberedIndex = PACKAGE_MANAGERS.findIndex((manager) => manager.name === remembered);
    if (rememberedIndex !== -1) {
      selectedIndex.value = rememberedIndex;
    }
  } catch {
    // Storage can be blocked; npm stays selected
  }
});

function select(index: number): void {
  selectedIndex.value = index;
  hasCopied.value = false;
  try {
    window.localStorage.setItem(STORAGE_KEY, PACKAGE_MANAGERS[index].name);
  } catch {
    // The choice is simply not remembered
  }
}

/** Left and right move between the tabs, as in any tab list. */
function onTabKeydown(event: KeyboardEvent): void {
  const lastIndex = PACKAGE_MANAGERS.length - 1;
  let nextIndex = selectedIndex.value;
  if (event.key === 'ArrowRight') {
    nextIndex = selectedIndex.value === lastIndex ? 0 : selectedIndex.value + 1;
  } else if (event.key === 'ArrowLeft') {
    nextIndex = selectedIndex.value === 0 ? lastIndex : selectedIndex.value - 1;
  } else if (event.key === 'Home') {
    nextIndex = 0;
  } else if (event.key === 'End') {
    nextIndex = lastIndex;
  } else {
    return;
  }
  event.preventDefault();
  select(nextIndex);
  tabs.value[nextIndex]?.focus();
}

async function copyCommand(): Promise<void> {
  try {
    await navigator.clipboard.writeText(selected.value.command);
    hasCopied.value = true;
    setTimeout(() => {
      hasCopied.value = false;
    }, COPIED_MILLISECONDS);
  } catch {
    // Clipboard access can be refused; the command is on screen to copy by hand
  }
}
</script>

<template>
  <div class="rs-install-tabs">
    <div
      class="rs-install-tablist"
      role="tablist"
      aria-label="Package manager"
      :style="{ '--rs-install-index': selectedIndex }"
      @keydown="onTabKeydown"
    >
      <button
        v-for="(manager, index) in PACKAGE_MANAGERS"
        :id="`rs-install-tab-${manager.name}`"
        :key="manager.name"
        ref="tabs"
        type="button"
        role="tab"
        aria-controls="rs-install-panel"
        :aria-selected="index === selectedIndex"
        :tabindex="index === selectedIndex ? 0 : -1"
        @click="select(index)"
      >
        {{ manager.name }}
      </button>
      <i class="rs-install-indicator" aria-hidden="true" />
    </div>

    <button
      id="rs-install-panel"
      type="button"
      class="rs-install-command"
      role="tabpanel"
      :aria-labelledby="`rs-install-tab-${selected.name}`"
      :title="hasCopied ? 'Copied' : 'Copy the command'"
      @click="copyCommand"
    >
      <span class="rs-install-dollar" aria-hidden="true">$</span>
      <Transition name="rs-install-swap" mode="out-in">
        <code :key="selected.name">{{ selected.command }}</code>
      </Transition>
      <span class="rs-install-copier" :class="{ 'has-copied': hasCopied }">
        <svg v-if="hasCopied" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.4 8.6 6.6 11.6 12.8 4.8" /></svg>
        <svg v-else viewBox="0 0 16 16" aria-hidden="true"><rect x="5.4" y="5.4" width="8" height="8" rx="1.8" /><path d="M10.6 3.2a1.6 1.6 0 0 0-1.5-.6H4.2a1.6 1.6 0 0 0-1.6 1.6v4.9a1.6 1.6 0 0 0 .6 1.5" /></svg>
        <span class="visually-hidden" aria-live="polite">{{ hasCopied ? 'Copied' : '' }}</span>
      </span>
    </button>
  </div>
</template>

<style scoped>
.rs-install-tabs {
  width: 100%;
  max-width: 372px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 12px;
  background: var(--rs-paper);
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(22, 24, 28, 0.04);
}

.rs-install-tablist {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper-tint);
}

.rs-install-tablist button {
  height: 36px;
  border: 0;
  background: none;
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  color: var(--rs-text-faint);
  cursor: pointer;
  transition: color 0.15s ease;
}

.rs-install-tablist button + button {
  border-left: 1px solid var(--rs-border);
}

.rs-install-tablist button:hover,
.rs-install-tablist button[aria-selected='true'] {
  color: var(--rs-text);
}

.rs-install-tablist button[aria-selected='true'] {
  font-weight: 500;
  background: var(--rs-paper);
}

.rs-install-tablist button:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: -3px;
  border-radius: 8px;
}

/* One orange bar that slides under the tab in use */
.rs-install-indicator {
  position: absolute;
  left: 0;
  bottom: -1px;
  width: 25%;
  height: 2px;
  background: var(--rs-orange);
  transform: translateX(calc(var(--rs-install-index) * 100%));
  transition: transform 0.32s cubic-bezier(0.3, 0.9, 0.25, 1);
}

.rs-install-command {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 46px;
  padding: 0 8px 0 16px;
  border: 0;
  background: none;
  font-family: var(--rs-font-mono);
  font-size: 14px;
  color: var(--rs-text);
  text-align: left;
  cursor: pointer;
}

.rs-install-command:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: -3px;
  border-radius: 10px;
}

.rs-install-dollar {
  color: var(--rs-text-ghost);
  user-select: none;
}

.rs-install-command code {
  flex: 1;
  min-width: 0;
  font: inherit;
  white-space: nowrap;
}

.rs-install-swap-enter-active,
.rs-install-swap-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}

.rs-install-swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.rs-install-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.rs-install-copier {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  color: var(--rs-text-faint);
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
}

.rs-install-command:hover .rs-install-copier {
  background: var(--rs-paper-tint);
  color: var(--rs-text);
}

.rs-install-copier.has-copied {
  color: var(--rs-orange-deep);
}

.rs-install-copier svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (prefers-reduced-motion: reduce) {
  .rs-install-indicator {
    transition: none;
  }
}
</style>
