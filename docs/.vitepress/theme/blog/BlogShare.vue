<script setup lang="ts">
/**
 * Share the article: copy its address, or post it to X, LinkedIn or Hacker News. Plain links to
 * each site's own sharing page, no script of theirs and nothing loaded from them; the one button
 * copies the address with the browser's clipboard, and says so for a moment.
 */
import { computed, ref } from 'vue';
import { absoluteUrl } from './site.ts';
import { useBlog } from './useBlog.ts';

const { post } = useBlog();
const COPIED_MILLISECONDS = 1600;
const hasCopied = ref(false);

const address = computed(() => (post.value === undefined ? '' : absoluteUrl(post.value.url)));
const links = computed(() => {
  const url = encodeURIComponent(address.value);
  const title = encodeURIComponent(post.value?.title ?? '');
  return [
    { name: 'X', label: 'Share on X', href: `https://x.com/intent/post?url=${url}&text=${title}` },
    { name: 'LinkedIn', label: 'Share on LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${url}` },
    { name: 'Hacker News', label: 'Submit to Hacker News', href: `https://news.ycombinator.com/submitlink?u=${url}&t=${title}` },
  ];
});

async function copyAddress(): Promise<void> {
  try {
    await navigator.clipboard.writeText(address.value);
    hasCopied.value = true;
    setTimeout(() => {
      hasCopied.value = false;
    }, COPIED_MILLISECONDS);
  } catch {
    // The clipboard can be refused; the address is in the browser's bar to copy by hand
  }
}
</script>

<template>
  <div v-if="post" class="rs-bshare">
    <p class="rs-bshare-label" id="share-label">Share this article</p>
    <ul aria-labelledby="share-label">
      <li>
        <button type="button" class="rs-bshare-link" @click="copyAddress">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5a3 3 0 0 0 4.2 0l2.1-2.1a3 3 0 0 0-4.2-4.2l-.8.8M9.5 6.5a3 3 0 0 0-4.2 0L3.2 8.6a3 3 0 0 0 4.2 4.2l.8-.8" /></svg>
          <span aria-live="polite">{{ hasCopied ? 'Link copied' : 'Copy link' }}</span>
        </button>
      </li>
      <li v-for="link in links" :key="link.name">
        <a class="rs-bshare-link" :href="link.href" target="_blank" rel="noopener noreferrer" :aria-label="link.label">
          {{ link.name }}
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5h5.5V8M9.2 2.8 2.8 9.2" /></svg>
        </a>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.rs-bshare {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 18px;
  margin-top: 40px;
  padding: 18px 0;
  border-top: 1px solid var(--rs-border);
  border-bottom: 1px solid var(--rs-border);
}

.rs-bshare-label {
  margin: 0;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--rs-text-faint);
}

.rs-bshare ul {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-bshare li {
  margin: 0;
}

.rs-bshare-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 14px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 10px;
  background: var(--rs-paper);
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--rs-text);
  text-decoration: none;
  cursor: pointer;
  transition:
    border-color 0.18s ease,
    transform 0.18s ease;
}

.rs-bshare-link:hover {
  border-color: var(--rs-ink);
  transform: translateY(-1px);
}

.rs-bshare-link:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

.rs-bshare-link svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-bshare a.rs-bshare-link svg {
  width: 10px;
  height: 10px;
  color: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .rs-bshare-link:hover {
    transform: none;
  }
}
</style>
