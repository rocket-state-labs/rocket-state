<script setup lang="ts">
/**
 * The docs version in the header, and the menu to read another one.
 *
 * Each version is a build of its own (see `theme/versions.ts`), so moving to another version
 * is a page load, never a move inside this app: the same page there when that version has
 * it, else that version's start. The list is read at run time from the site's
 * `versions.json`, so an old build offers versions newer than itself.
 *
 * It is shown on doc pages and not on the home page: the header is shared with the home page,
 * which is drawn to its own standard.
 *
 * Keyboard: the button opens and closes the menu; Down and Up move into it and through it,
 * Home and End go to its ends, Escape closes it and gives the focus back to the button, and
 * Tab out of it closes it.
 */
import { useData, useRoute } from 'vitepress';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  type ListedVersion,
  type RocketThemeConfig,
  type VersionTarget,
  findPageIn,
  loadVersions,
  readOwnPath,
  readPagePath,
} from '../versions';

const { theme, site, frontmatter } = useData<RocketThemeConfig>();
const route = useRoute();

const info = computed(() => theme.value.docsVersion);
const ownPath = computed(() => readOwnPath(info.value, site.value.base));
const pagePath = computed(() => readPagePath(route.path, site.value.base));
const isShown = computed(() => frontmatter.value.layout !== 'home');

/**
 * A pre-release's label is its number and its stage (`0.1 alpha`, see `docsVersion.ts`). They
 * are drawn apart so that where the bar has no room to spare the stage can be one sign (`0.1α`)
 * instead of leaving the bar.
 */
const labelParts = computed(() => {
  const [number, ...stage] = info.value.label.split(' ');
  return { number, stage: stage.join(' ') };
});
const SHORT_STAGES: Record<string, string> = { alpha: 'α', beta: 'β' };
const shortStage = computed(() => SHORT_STAGES[labelParts.value.stage] ?? labelParts.value.stage);

const isOpen = ref(false);
/** Until `versions.json` has been read, this build is the only version there is */
const versions = ref<ListedVersion[]>([{ label: info.value.label, path: ownPath.value }]);

const root = ref<HTMLElement>();
const button = ref<HTMLButtonElement>();

onMounted(async () => {
  versions.value = await loadVersions(info.value, ownPath.value);
});

/** The newest version is the one at the site root, whatever `versions.json` says or not */
function isNewest(version: ListedVersion): boolean {
  return version.path === '';
}

/** Where a version's entry leads: this very page, the same page there, or its start */
function targetOf(version: ListedVersion): VersionTarget {
  if (version.path === ownPath.value) {
    return { url: route.path, isSamePage: true };
  }
  return findPageIn(info.value, version, pagePath.value);
}

/** What a screen reader says for an entry; `aria-current` adds that it is the one being read */
function spokenName(version: ListedVersion): string {
  const parts = [`Version ${version.label}`];
  if (isNewest(version)) {
    parts.push('latest');
  }
  if (!targetOf(version).isSamePage) {
    parts.push('this page is not in it, opens its start page');
  }
  return parts.join(', ');
}

function menuLinks(): HTMLAnchorElement[] {
  return Array.from(root.value?.querySelectorAll<HTMLAnchorElement>('.rs-version-menu a') ?? []);
}

async function open(focusIndex?: number): Promise<void> {
  isOpen.value = true;
  if (focusIndex === undefined) {
    return;
  }
  await nextTick();
  menuLinks().at(focusIndex)?.focus();
}

function close(returnFocus: boolean): void {
  isOpen.value = false;
  if (returnFocus) {
    button.value?.focus();
  }
}

function toggle(): void {
  if (isOpen.value) {
    close(false);
    return;
  }
  void open();
}

function onButtonKey(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    void open(0);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    void open(-1);
  }
}

function onMenuKey(event: KeyboardEvent): void {
  const links = menuLinks();
  const index = links.indexOf(document.activeElement as HTMLAnchorElement);
  const moves: Record<string, number> = {
    ArrowDown: (index + 1) % links.length,
    ArrowUp: (index - 1 + links.length) % links.length,
    Home: 0,
    End: links.length - 1,
  };
  const next = moves[event.key];
  if (next === undefined) {
    return;
  }
  event.preventDefault();
  links[next]?.focus();
}

/** Closes the menu when the focus leaves it, by Tab or by a click elsewhere */
function onFocusOut(event: FocusEvent): void {
  const next = event.relatedTarget as Node | null;
  if (next === null || !root.value?.contains(next)) {
    isOpen.value = false;
  }
}

function onPointerDown(event: PointerEvent): void {
  if (!root.value?.contains(event.target as Node)) {
    isOpen.value = false;
  }
}

watch(isOpen, (nowOpen) => {
  if (nowOpen) {
    document.addEventListener('pointerdown', onPointerDown);
  } else {
    document.removeEventListener('pointerdown', onPointerDown);
  }
});

onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown));

// A move to another page inside this version closes the menu
watch(pagePath, () => {
  isOpen.value = false;
});

/**
 * A plain click on the same page in another version keeps the heading the reader is at
 * (`#...`), which the link cannot know in advance. A click with a modifier (a new tab) is the
 * browser's. The entry of this version only closes the menu.
 */
function choose(event: MouseEvent, version: ListedVersion): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  event.preventDefault();
  if (version.path === ownPath.value) {
    close(true);
    return;
  }
  const target = targetOf(version);
  window.location.assign(target.isSamePage ? `${target.url}${window.location.hash}` : target.url);
}
</script>

<template>
  <div
    v-if="isShown"
    ref="root"
    class="rs-version"
    @focusout="onFocusOut"
    @keydown.esc="close(true)"
  >
    <button
      ref="button"
      type="button"
      class="rs-version-button"
      :aria-expanded="isOpen"
      aria-controls="rs-version-menu"
      :aria-label="`Docs version ${info.label}`"
      @click="toggle"
      @keydown="onButtonKey"
    >
      <span aria-hidden="true"
        ><span class="rs-version-prefix">v</span>{{ labelParts.number
        }}<span v-if="labelParts.stage" class="rs-version-stage-full">{{ labelParts.stage }}</span
        ><span v-if="labelParts.stage" class="rs-version-stage-short">{{ shortStage }}</span></span
      >
      <svg class="rs-version-chevron" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M3 4.5 6 7.5 9 4.5" />
      </svg>
    </button>

    <div v-show="isOpen" id="rs-version-menu" class="rs-version-menu" @keydown="onMenuKey">
      <p id="rs-version-title" class="rs-version-title">Docs version</p>
      <ul aria-labelledby="rs-version-title">
        <li v-for="version in versions" :key="version.path">
          <a
            :href="targetOf(version).url"
            target="_self"
            :aria-current="version.path === ownPath ? 'page' : undefined"
            :aria-label="spokenName(version)"
            @click="choose($event, version)"
          >
            <span class="rs-version-label">{{ version.label }}</span>
            <span v-if="isNewest(version)" class="rs-version-tag">latest</span>
            <span v-if="!targetOf(version).isSamePage" class="rs-version-note"> start page </span>
            <svg
              v-if="version.path === ownPath"
              class="rs-version-check"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
            </svg>
          </a>
        </li>
      </ul>
      <a
        v-if="info.releaseNotes"
        class="rs-version-notes"
        :href="info.releaseNotes"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Release notes, on GitHub, in a new tab"
      >
        Release notes
        <span class="rs-version-out" aria-hidden="true">&#8599;</span>
      </a>
    </div>
  </div>
</template>

<style>
/*
 * In the header the version stands right after the menu of sections and before the
 * divider of the theme switch. The theme puts slot content last, so the controls after the
 * menu are moved behind it. Only on a doc page's header: the home page's has no version.
 */
.VPNavBar:not(.home) .content-body > .rs-version {
  order: 1;
}

.VPNavBar:not(.home) .content-body > :is(.appearance, .social-links, .extra, .hamburger) {
  order: 2;
}
</style>

<style scoped>
.rs-version {
  position: relative;
  display: flex;
  align-items: center;
  margin-left: 12px;
}

@media (max-width: 767px) {
  .rs-version {
    margin-left: 0;
  }
}

/* A pre-release's stage, after its number: `v0.1 alpha` */
.rs-version-stage-full {
  margin-left: 1ch;
}

.rs-version-stage-short {
  display: none;
}

/* Just wide enough for the menu of sections, the bar has no room to spare: the version
   keeps its number and lets the "v" and the chevron go, and a pre-release's stage is one sign
   (`0.1α`). From 960px the sidebar takes its share of the bar, and the same holds up to 1040px:
   there `v1.0` and its chevron pushed the menu of the bar's ends out of the window by 17px */
@media (min-width: 768px) and (max-width: 879px), (min-width: 960px) and (max-width: 1039px) {
  .rs-version {
    margin-left: -6px;
  }

  .rs-version-button {
    padding: 0 6px;
  }

  .rs-version-prefix,
  .rs-version-chevron,
  .rs-version-stage-full {
    display: none;
  }

  .rs-version-stage-short {
    display: inline;
  }
}

.rs-version-button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 7px 0 9px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 6px;
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1;
  color: var(--rs-text-muted);
  background: var(--rs-paper);
  transition:
    color 0.15s ease,
    border-color 0.15s ease;
}

.rs-version-button:hover,
.rs-version-button[aria-expanded='true'] {
  color: var(--rs-text);
  border-color: var(--rs-ink);
}

.rs-version-button:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-version-chevron {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s ease;
}

.rs-version-button[aria-expanded='true'] .rs-version-chevron {
  transform: rotate(180deg);
}

.rs-version-menu {
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  z-index: 10;
  min-width: 232px;
  max-height: calc(100vh - var(--vp-nav-height) - 24px);
  overflow-y: auto;
  padding: 8px;
  border: 1px solid var(--rs-border);
  border-radius: 12px;
  background: var(--vp-c-bg-elv);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.05),
    0 14px 34px -14px rgba(22, 24, 28, 0.28);
  white-space: normal;
}

.dark .rs-version-menu {
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.03),
    0 18px 40px -14px rgba(0, 0, 0, 0.8);
}

/* The name of the menu, a small mono label like the sidebar's section names */
.rs-version-title {
  margin: 4px 10px 6px;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--rs-text-faint);
}

.rs-version-menu ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-version-menu ul a {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border-radius: 7px;
  line-height: 34px;
  font-family: var(--rs-font-mono);
  font-size: 13.5px;
  font-weight: 500;
  color: var(--rs-text);
  transition: background-color 0.15s ease;
}

.rs-version-menu a:hover,
.rs-version-menu a:focus-visible {
  background: var(--rs-paper-tint);
  outline: none;
}

.rs-version-menu a:focus-visible {
  box-shadow: inset 0 0 0 1.5px var(--rs-orange);
}

.rs-version-menu ul a[aria-current='page'] {
  font-weight: 600;
}

.rs-version-label {
  min-width: 3ch;
}

.rs-version-tag {
  padding: 0 6px;
  border: 1px solid var(--rs-border);
  border-radius: 5px;
  font-size: 11px;
  line-height: 18px;
  color: var(--rs-text-muted);
}

.rs-version-note {
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  font-weight: 400;
  color: var(--rs-text-faint);
}

.rs-version-check {
  width: 16px;
  height: 16px;
  margin-left: auto;
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-version-notes {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 6px;
  padding: 9px 10px 4px;
  border-top: 1px solid var(--rs-border);
  border-radius: 0 0 7px 7px;
  font-size: 13px;
  color: var(--rs-text-muted);
  white-space: nowrap;
}

.rs-version-notes:hover,
.rs-version-notes:focus-visible {
  color: var(--rs-text);
  background: none;
}

.rs-version-out {
  font-size: 13px;
}

@media (prefers-reduced-motion: reduce) {
  .rs-version-chevron {
    transition: none;
  }
}
</style>
