<script setup lang="ts">
/**
 * The line above a doc page's title: which part of the site the page is in, and
 * which group of that part. It is read from the sidebar, so a page that moves in
 * the sidebar says so here by itself.
 */
import { useData, useRoute } from 'vitepress';
import { computed } from 'vue';

interface SidebarEntry {
  text?: string;
  link?: string;
  items?: SidebarEntry[];
}

/** The arm of the site each first folder belongs to: the Engine's three parts say "Engine". */
const SECTIONS: Record<string, string> = {
  '/why/': 'Why',
  '/agent/': 'Agent',
  '/libraries/': 'Libraries',
  '/learn/': 'Engine',
  '/from/': 'Engine',
  '/recipes/': 'Engine',
  '/reference/': 'Reference',
};

/** `/libraries/` for `/libraries/redux/install`: the arm is named by the first folder alone. */
function firstFolderOf(path: string): string {
  return `/${path.split('/')[1] ?? ''}/`;
}

const { theme, site } = useData();
const route = useRoute();

function normalize(path: string): string {
  return path.replace(/(index)?\.html$/, '').replace(/\/$/, '');
}

const trail = computed<string[]>(() => {
  // The sidebar's links leave out the base the site is served under (an older version's
  // `/v/1/`, a fork's `/rocket-state/`), so the page's path is read without it too
  const pagePath = route.path.slice(site.value.base.length - 1);
  const path = normalize(pagePath);
  const sidebar = (theme.value.sidebar ?? {}) as Record<string, SidebarEntry[]>;
  for (const [prefix, groups] of Object.entries(sidebar)) {
    if (!pagePath.startsWith(prefix)) {
      continue;
    }
    const group = groups.find((entry) =>
      (entry.items ?? []).some((item) => normalize(item.link ?? '') === path),
    );
    const section = SECTIONS[firstFolderOf(prefix)] ?? '';
    // A part with one group has nothing more to say than its own name
    const groupName = groups.length > 1 ? group?.text : undefined;
    return [section, groupName].filter((name): name is string => name !== undefined && name !== '');
  }
  return [];
});
</script>

<template>
  <p v-if="trail.length > 0" class="rs-eyebrow">
    <template v-for="(name, index) in trail" :key="name">
      <i v-if="index > 0" aria-hidden="true" />
      <span>{{ name }}</span>
    </template>
  </p>
</template>
