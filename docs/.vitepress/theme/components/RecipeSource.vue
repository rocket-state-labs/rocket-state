<script setup lang="ts">
/**
 * The link from a recipe's snippet to the whole recipe on GitHub. The repository's
 * address is the one the site's header links to (read from `package.json`), so a
 * page never types it.
 */
import { computed } from 'vue';
import { useData } from 'vitepress';

const props = defineProps<{
  /** The recipe's path inside `recipes/`: a file (`patterns/suspense.tsx`) or a folder (`apps/react`). */
  path: string;
}>();

const { theme } = useData();
const href = computed(() => {
  const links = (theme.value.socialLinks ?? []) as Array<{ icon: unknown; link: string }>;
  const repository = links.find((link) => link.icon === 'github')?.link ?? '';
  const kind = /\.[a-z]+$/.test(props.path) ? 'blob' : 'tree';
  return `${repository}/${kind}/main/recipes/${props.path}`;
});
</script>

<template>
  <p class="rs-recipe-source">
    <a :href="href" target="_blank" rel="noopener">
      <code>recipes/{{ path }}</code>
      <span>on GitHub</span>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
    </a>
  </p>
</template>
