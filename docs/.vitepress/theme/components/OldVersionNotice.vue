<script setup lang="ts">
/**
 * Above every doc page of an older version: which version this is, and the way to the same
 * page in the newest one (or to its start, when the newest has no such page). The newest
 * version's name is read at run time from the site's `versions.json`, so a page built long
 * ago names the version that is newest today.
 */
import { useData, useRoute } from 'vitepress';
import { computed, onMounted, ref } from 'vue';
import {
  type ListedVersion,
  type RocketThemeConfig,
  findPageIn,
  loadVersions,
  readOwnPath,
  readPagePath,
} from '../versions';

const { theme, site } = useData<RocketThemeConfig>();
const route = useRoute();

const info = computed(() => theme.value.docsVersion);
const pagePath = computed(() => readPagePath(route.path, site.value.base));

/** Until `versions.json` has been read, the newest is known only as the one at the site root */
const newest = ref<ListedVersion>({ label: '', path: '' });

onMounted(async () => {
  if (info.value.isLatest) {
    return;
  }
  const versions = await loadVersions(info.value, readOwnPath(info.value, site.value.base));
  const listedNewest = versions[0];
  if (listedNewest?.path === '') {
    newest.value = listedNewest;
  }
});

const target = computed(() => findPageIn(info.value, newest.value, pagePath.value));
const newestName = computed(() =>
  newest.value.label === '' ? 'the newest version' : `${newest.value.label}, the newest`,
);
const newestShortName = computed(() =>
  newest.value.label === '' ? 'the newest version' : newest.value.label,
);
</script>

<template>
  <aside v-if="!info.isLatest" class="rs-old-version" aria-label="Older version">
    <p>
      These are the docs of Rocket State <strong>{{ info.label }}</strong>, an older version.
      <template v-if="target.isSamePage">
        <a :href="target.url" target="_self">
          Read this page in {{ newestName }} <span aria-hidden="true">&rarr;</span>
        </a>
      </template>
      <template v-else>
        This page is not in {{ newestName }}.
        <a :href="target.url" target="_self">
          Go to {{ newestShortName }} <span aria-hidden="true">&rarr;</span>
        </a>
      </template>
    </p>
  </aside>
</template>

<style scoped>
.rs-old-version {
  margin: 0 0 28px;
  padding: 12px 16px;
  border: 1px solid var(--rs-border);
  border-left: 3px solid var(--rs-orange);
  border-radius: 6px;
  background: var(--rs-orange-soft);
}

.rs-old-version p {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.6;
  color: var(--rs-text);
}

.rs-old-version strong {
  font-family: var(--rs-font-mono);
  font-size: 0.93em;
  font-weight: 600;
}

.rs-old-version a {
  margin-left: 4px;
  font-weight: 600;
  color: var(--rs-text);
  text-decoration: underline;
  text-decoration-color: var(--rs-orange);
  text-underline-offset: 3px;
  white-space: nowrap;
}

.rs-old-version a:hover {
  text-decoration-thickness: 2px;
}

.rs-old-version a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
  border-radius: 2px;
}

@media (max-width: 767px) {
  .rs-old-version a {
    white-space: normal;
  }
}
</style>
