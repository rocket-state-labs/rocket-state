<script setup lang="ts">
/**
 * One entry of the Libraries menu in the header: a library's logo and name, leading to its own
 * pages (Rocket State's to the Engine), or, with `isAll`, the page that lists them all. The menu
 * is `nav` in `sidebar.ts`, made of these, so that it names the libraries `LIBRARIES` names, in
 * that order.
 *
 * VitePress draws it twice: in the bar's drop-down, and in the menu that covers the screen on a
 * phone (`screenMenu`), which must close as a link in it is followed.
 */
import { useRoute, withBase } from 'vitepress';
import { computed, inject } from 'vue';
import { libraryOf } from '../libraries/libraries';
import { pickLibrary } from '../libraries/pickedLibrary';
import LibraryLogo from './LibraryLogo.vue';

const props = defineProps<{
  /** The library, by its id in `LIBRARIES`. */
  id?: string;
  /** The entry that leads to the page listing every library. */
  isAll?: boolean;
  /** Set by VitePress in the menu that covers the screen on a phone. */
  screenMenu?: boolean;
}>();

const route = useRoute();
const closeScreen = inject<(() => void) | undefined>('close-screen', undefined);

const library = computed(() => (props.id === undefined ? undefined : libraryOf(props.id)));
const link = computed(() => (props.isAll ? '/libraries/' : (library.value?.link ?? '/libraries/')));
const name = computed(() => (props.isAll ? 'All libraries' : (library.value?.name ?? '')));

/** The page shown is this entry's, or one of its pages: the list itself only on its own address. */
const isActive = computed(() => {
  const path = route.path.replace(/\.html$/, '');
  if (props.isAll || library.value?.id === 'rocket') {
    return path === withBase(link.value);
  }
  return path.startsWith(withBase(link.value));
});

function follow(): void {
  // Choosing a library here is a pick, as a click on its icon on the home page is
  if (library.value !== undefined) {
    pickLibrary(library.value.id);
  }
  if (props.screenMenu) {
    closeScreen?.();
  }
}
</script>

<template>
  <div class="rs-library-menu-item" :class="{ 'is-all': isAll, 'is-screen': screenMenu }">
    <a
      class="rs-library-menu-link"
      :class="{ 'is-active': isActive }"
      :href="withBase(link)"
      :aria-current="isActive ? 'page' : undefined"
      @click="follow"
    >
      <LibraryLogo v-if="library !== undefined" :id="library.logo" />
      <span v-else class="rs-library-menu-all" aria-hidden="true">
        <svg viewBox="0 0 16 16"><rect x="1.5" y="1.5" width="5" height="5" rx="1.2" /><rect x="9.5" y="1.5" width="5" height="5" rx="1.2" /><rect x="1.5" y="9.5" width="5" height="5" rx="1.2" /><rect x="9.5" y="9.5" width="5" height="5" rx="1.2" /></svg>
      </span>
      <span class="rs-library-menu-name">{{ name }}</span>
      <span v-if="library?.id === 'rocket'" class="rs-library-menu-note">Engine</span>
    </a>
  </div>
</template>

<style scoped>
/* The look of VitePress's own menu entries (VPMenuLink), with room for a logo */
.rs-library-menu-link {
  display: flex;
  align-items: center;
  gap: 2px;
  border-radius: 6px;
  padding: 0 12px;
  line-height: 32px;
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-text-1);
  white-space: nowrap;
  transition:
    background-color 0.25s,
    color 0.25s;
}

.rs-library-menu-link:hover {
  color: var(--vp-c-brand-1);
  background-color: var(--vp-c-default-soft);
}

.rs-library-menu-link:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: -2px;
}

.rs-library-menu-link.is-active {
  color: var(--vp-c-brand-1);
}

/* "All libraries" heads the menu, set apart by a line, as VitePress sets a group apart */
.rs-library-menu-item.is-all {
  margin-bottom: 8px;
  border-bottom: 1px solid var(--vp-c-divider);
  padding-bottom: 8px;
}

.rs-library-menu-all {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
  margin-right: 7px;
}

.rs-library-menu-all svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
}

.rs-library-menu-note {
  margin-left: auto;
  padding-left: 16px;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--vp-c-text-3);
}

/* In the menu that covers a phone's screen: VitePress's own entries there (VPNavScreenMenuGroupLink) */
.is-screen .rs-library-menu-link {
  margin-left: 12px;
  padding: 0;
  line-height: 32px;
  font-size: 14px;
  font-weight: 400;
  color: var(--vp-c-text-1);
}

.is-screen .rs-library-menu-link:hover {
  background-color: transparent;
}

.is-screen.is-all {
  margin-bottom: 4px;
  padding-bottom: 4px;
}
</style>
